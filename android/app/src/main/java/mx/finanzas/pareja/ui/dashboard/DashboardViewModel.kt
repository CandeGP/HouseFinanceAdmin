package mx.finanzas.pareja.ui.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import mx.finanzas.pareja.alerts.currentAlerts
import mx.finanzas.pareja.domain.CycleAlert
import mx.finanzas.pareja.data.CardCycleStatus
import mx.finanzas.pareja.data.Category
import mx.finanzas.pareja.data.FinanceRepository
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.TxStatus
import mx.finanzas.pareja.data.userMessage
import mx.finanzas.pareja.domain.Allowance
import mx.finanzas.pareja.domain.CardCycleView
import mx.finanzas.pareja.domain.dailyAllowance
import mx.finanzas.pareja.domain.parseAmount
import mx.finanzas.pareja.domain.setAside
import kotlinx.datetime.plus
import mx.finanzas.pareja.domain.DashboardSummary
import mx.finanzas.pareja.domain.NO_QUINCENAS
import mx.finanzas.pareja.domain.NextPayment
import mx.finanzas.pareja.domain.QuincenaTotals
import mx.finanzas.pareja.domain.nextPayment
import mx.finanzas.pareja.domain.paymentObligations
import mx.finanzas.pareja.domain.quincenaTotals
import mx.finanzas.pareja.domain.RECURRING_LOOKBACK_MONTHS
import mx.finanzas.pareja.domain.RecurringCharge
import mx.finanzas.pareja.domain.SpendingSlice
import mx.finanzas.pareja.domain.detectRecurring
import mx.finanzas.pareja.domain.spendingByCategory
import mx.finanzas.pareja.domain.buildDashboard
import mx.finanzas.pareja.domain.LoanTotals
import mx.finanzas.pareja.domain.buildLoanViews
import mx.finanzas.pareja.domain.loanTotals

/** Qué datos se ven: solo los míos o los de ambos (vista compartida, solo lectura). */
enum class Scope { MINE, BOTH }

data class DashboardUiState(
    val loading: Boolean = true,
    val scope: Scope = Scope.MINE,
    val summary: DashboardSummary = buildDashboard(emptyList()),
    val error: String? = null,
    /** Cobros capturados automáticamente que esperan revisión. */
    val pendingCount: Int = 0,
    /** Cómo va el pago del último ciclo cerrado de cada tarjeta (por id). */
    val statuses: Map<String, CardCycleStatus> = emptyMap(),
    /** Cargos que se repiten cada mes y se esperan pronto (suscripciones, servicios, renta). */
    val recurring: List<RecurringCharge> = emptyList(),
    /** Lo que toca pagar de cada tarjeta (por id) y cuándo. */
    val nextPayments: Map<String, NextPayment> = emptyMap(),
    /** Lo que vence este mes, separado por quincena de la fecha de pago. */
    val quincenas: QuincenaTotals = NO_QUINCENAS,
    /** Gasto del mes en curso por categoría, de mayor a menor (para la dona del Resumen). */
    val monthSpend: List<SpendingSlice> = emptyList(),
    /** Lo que te deben y lo que debes en préstamos y cobros divididos (solo los tuyos). */
    val loanTotals: LoanTotals = LoanTotals(owedToYou = 0.0, youOwe = 0.0),
    /** La quincena en curso es la 1ª (días 1 al 15); si no, la 2ª. Se marca en amarillo en Resumen. */
    val firstQuincenaActive: Boolean = true,
    /** Ingreso mensual (opcional, solo del usuario) y lo que puede gastar hoy; null si no ha dado su ingreso. */
    val income: Double? = null,
    val allowance: Allowance? = null,
    val incomeError: String? = null,
    /** Avisos para la campana; null mientras cargan o si no se pudieron calcular. */
    val alerts: List<CycleAlert>? = null,
    /** «Puedes gastar hoy» está oculto salvo que se active en Cuenta. */
    val showAllowance: Boolean = false,
)

/** Último día de la 1ª quincena; del siguiente en adelante cuenta la 2ª. */
private const val FIRST_QUINCENA_LAST_DAY = 15

class DashboardViewModel(
    private val repo: FinanceRepository,
    private val userId: String,
    private val today: () -> LocalDate,
) : ViewModel() {
    private val _state = MutableStateFlow(DashboardUiState())
    val state: StateFlow<DashboardUiState> = _state.asStateFlow()

    private var allViews: List<CardCycleView> = emptyList()
    private var allTransactions: List<Transaction> = emptyList()
    private var allCategories: List<Category> = emptyList()
    private var income: Double? = null
    /** Lo que se aparta al mes para las metas de ahorro; si no responden, no resta nada. */
    private var goalsReserve = 0.0

    init {
        load()
    }

    fun load() {
        loadAlerts()
        loadPreferences()
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val ref = today()
                // Débito no tiene ciclo ni saldo por pagar: no entra al ranking ni a los pagos próximos.
                val cards = repo.cards().filterNot { it.archived || it.isDebit }
                // Una sola consulta para todas las tarjetas (estimación del ciclo y estado de pago).
                val snapshots = repo.cardSnapshots(cards.map { it.id }, ref).associateBy { it.cardId }
                allViews = cards.mapNotNull { card -> snapshots[card.id]?.estimate?.let { CardCycleView(card, it) } }
                val pending = runCatching { repo.pendingTransactions().count { it.ownerId == userId } }
                    .getOrDefault(0)
                // Un mes más que la ventana de detección, para no perder el primer cargo del límite.
                allTransactions = repo.transactions(ref.minus(RECURRING_LOOKBACK_MONTHS + 1, DateTimeUnit.MONTH), ref)
                // Solo pone nombre a la dona: si falla, las categorías salen como «Sin categoría».
                allCategories = runCatching { repo.categories() }.getOrDefault(emptyList())
                val statuses = allViews.mapNotNull { view -> snapshots[view.card.id]?.status?.let { view.card.id to it } }.toMap()
                // Opcional: si Préstamos falla, Resumen sigue funcionando sin esa tarjeta.
                val loans = runCatching {
                    val mine = repo.loans().filter { it.ownerId == userId }
                    loanTotals(buildLoanViews(mine, repo.loanRepayments().filter { r -> mine.any { it.id == r.loanId } }))
                }.getOrDefault(LoanTotals(owedToYou = 0.0, youOwe = 0.0))
                income = runCatching { repo.monthlyIncome() }.getOrNull()
                goalsReserve = runCatching {
                    repo.savingsGoals().filter { it.ownerId == userId }.sumOf { setAside(it.targetAmount, it.savedAmount, it.dueOn, ref).perMonth }
                }.getOrDefault(0.0)
                _state.update { it.copy(pendingCount = pending, statuses = statuses, loanTotals = loans) }
                publish(loading = false)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = userMessage(e)) }
            }
        }
    }

    /** También se llama al volver a Resumen, por si se cambió en Cuenta. */
    fun loadPreferences() {
        viewModelScope.launch {
            try {
                val show = repo.showAllowance()
                _state.update { it.copy(showAllowance = show) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Se conserva lo que ya se veía.
            }
        }
    }

    /** Aparte, para no retrasar el Resumen: necesita sus propias consultas. */
    private fun loadAlerts() {
        viewModelScope.launch {
            try {
                val alerts = currentAlerts(repo, userId, today())
                _state.update { it.copy(alerts = alerts) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Se conserva lo último que se calculó.
            }
        }
    }

    /** Siempre con lo mío, aunque la vista sea «Ambos»: el ingreso es de una sola persona. */
    private fun allowanceFor(now: LocalDate): Allowance? {
        val monthly = income ?: return null
        val mine = allTransactions.filter { it.ownerId == userId }
        val spent = mine
            .filter { it.status == TxStatus.CONFIRMED && it.occurredAt.year == now.year && it.occurredAt.monthNumber == now.monthNumber }
            .sumOf { it.amount }
        val monthEnd = LocalDate(now.year, now.monthNumber, 1).plus(1, DateTimeUnit.MONTH).minus(1, DateTimeUnit.DAY)
        val committed = detectRecurring(mine, now).filter { it.nextExpected <= monthEnd }.sumOf { it.amount } + goalsReserve
        return dailyAllowance(monthly, spent, committed, now)
    }

    fun saveIncome(text: String) {
        val amount = parseAmount(text)
        if (amount == null || amount <= 0) {
            _state.update { it.copy(incomeError = "Escribe un monto mayor a cero, por ejemplo 20000") }
            return
        }
        viewModelScope.launch {
            try {
                repo.setMonthlyIncome(amount)
                income = amount
                _state.update { it.copy(incomeError = null) }
                publish(loading = _state.value.loading)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(incomeError = userMessage(e)) }
            }
        }
    }

    fun setScope(scope: Scope) {
        _state.update { it.copy(scope = scope) }
        publish(loading = _state.value.loading)
    }

    private fun publish(loading: Boolean) {
        val scope = _state.value.scope
        val visible = if (scope == Scope.MINE) allViews.filter { it.card.ownerId == userId } else allViews
        val visibleTransactions =
            if (scope == Scope.MINE) allTransactions.filter { it.ownerId == userId } else allTransactions
        val now = today()
        val thisMonth = visibleTransactions.filter {
            it.occurredAt.year == now.year && it.occurredAt.monthNumber == now.monthNumber
        }
        val payments = visible.associate { view ->
            view.card.id to nextPayment(view, _state.value.statuses[view.card.id], now)
        }
        _state.update {
            it.copy(
                loading = loading,
                summary = buildDashboard(visible),
                recurring = detectRecurring(visibleTransactions, now),
                nextPayments = payments,
                monthSpend = spendingByCategory(thisMonth, allCategories),
                firstQuincenaActive = now.dayOfMonth <= FIRST_QUINCENA_LAST_DAY,
                income = income,
                allowance = allowanceFor(now),
                quincenas = quincenaTotals(
                    visible.flatMap { view -> paymentObligations(view, _state.value.statuses[view.card.id], now) },
                    now,
                ),
            )
        }
    }
}
