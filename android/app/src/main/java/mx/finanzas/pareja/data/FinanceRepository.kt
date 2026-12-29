package mx.finanzas.pareja.data

import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Edición completa de una tarjeta (los campos se serializan siempre). */
@Serializable
data class CardPatch(
    val name: String,
    val bank: String,
    val last4: String,
    @SerialName("credit_limit") val creditLimit: Double,
    @SerialName("cutoff_day") val cutoffDay: Int,
    @SerialName("due_day") val dueDay: Int,
)

/**
 * Edición completa de una tarjeta propia (todos los campos se serializan, incluidos los null, así
 * quitar el presupuesto o el color los limpia en el servidor).
 */
@Serializable
data class CardEditPatch(
    val name: String,
    val bank: String,
    val last4: String,
    @SerialName("credit_limit") val creditLimit: Double,
    @SerialName("cutoff_day") val cutoffDay: Int,
    @SerialName("due_day") val dueDay: Int,
    @SerialName("monthly_budget") val monthlyBudget: Double?,
    val color: String?,
    // Sin valores por defecto a propósito: así siempre se envían y cambiar a crédito, quitar la marca o apagar el cashback sí se guarda.
    @SerialName("has_cashback") val hasCashback: Boolean,
    val kind: String,
    val brand: String?,
)

/**
 * Único punto de acceso a datos de la app. La implementación real habla con Supabase;
 * las pruebas usan un doble en memoria.
 */
interface FinanceRepository {
    // Sesión
    suspend fun currentUserId(): String?
    suspend fun signIn(email: String, password: String)
    suspend fun signUp(email: String, password: String)
    /** [rawNonce] es el valor sin cifrar cuyo SHA-256 se le pasó a Google al pedir [idToken]. */
    suspend fun signInWithGoogle(idToken: String, rawNonce: String)
    suspend fun signOut()

    // Hogar
    suspend fun members(): List<Member>
    suspend fun createHousehold(name: String, displayName: String): String
    suspend fun createInvite(householdId: String): String
    suspend fun acceptInvite(code: String, displayName: String): String

    /** Nombre del hogar al que da acceso el código, o null si no existe, ya se usó o venció. No requiere sesión. */
    suspend fun checkInvite(code: String): String?

    // Catálogos
    suspend fun categories(): List<Category>

    /** Crea una categoría del hogar; los miembros pueden agregar las suyas. */
    suspend fun addCategory(householdId: String, name: String)

    /**
     * Gasto del mes calendario de [ref] por categoría (todas las del hogar, con o sin presupuesto), solo el
     * de quien consulta frente a su propio presupuesto.
     */
    suspend fun categoryMonthSpend(ref: LocalDate): List<CategorySpend>

    /** Fija MI presupuesto mensual de una categoría (el de mi pareja es aparte); null lo quita. */
    suspend fun setCategoryBudget(id: String, amount: Double?)
    suspend fun cards(): List<Card>
    suspend fun addCard(card: NewCard)
    suspend fun updateCard(id: String, patch: CardPatch)

    /** Guarda la edición completa de una tarjeta propia (datos, presupuesto y color). */
    suspend fun editCard(id: String, patch: CardEditPatch)
    suspend fun setCardFrozen(id: String, frozen: Boolean)
    suspend fun archiveCard(id: String)

    /** Deshace [archiveCard]: la tarjeta vuelve a mostrarse con todos sus gastos. */
    suspend fun restoreCard(id: String)
    suspend fun cycleEstimate(cardId: String, ref: LocalDate): CycleEstimate?

    /** Mensualidades que faltan de las compras a meses, ciclo por ciclo, desde el ciclo abierto de cada tarjeta. */
    suspend fun msiSchedule(ref: LocalDate, months: Int = 12): List<MsiInstallment>

    /** Capturas del saldo del banco, la más reciente primero. */
    suspend fun balanceChecks(): List<CardBalanceCheck>
    suspend fun addBalanceCheck(check: NewCardBalanceCheck)

    /** Estimación y estado de pago de varias tarjetas. La versión de Supabase lo trae en una sola consulta. */
    suspend fun cardSnapshots(cardIds: List<String>, ref: LocalDate): List<CardSnapshot> =
        snapshotsOneByOne(cardIds, ref).withCredits(cardCreditsOrEmpty())

    /** Adelantos y abonos a capital de todas las tarjetas del hogar, el más reciente primero. */
    suspend fun cardCredits(): List<CardPayment> = emptyList()

    /** Sin la migración de destinos en el servidor la consulta falla: el Resumen sigue sin descontar adelantos. */
    suspend fun cardCreditsOrEmpty(): List<CardPayment> =
        try {
            cardCredits()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            emptyList()
        }

    /** Gasto del mes calendario de [ref] frente al presupuesto de la tarjeta. */
    suspend fun cardMonthSpend(cardId: String, ref: LocalDate): MonthSpend?

    /** Fija el presupuesto mensual de una tarjeta propia; null lo quita. */
    suspend fun setCardBudget(id: String, amount: Double?)

    /** Estado de pago del último ciclo cerrado de la tarjeta; null si la tarjeta no existe. */
    suspend fun cardCycleStatus(cardId: String, ref: LocalDate): CardCycleStatus?

    /** Pagos registrados a la tarjeta para el ciclo que cierra en [cutoff], el más reciente primero. */
    suspend fun cardPayments(cardId: String, cutoff: LocalDate): List<CardPayment>
    suspend fun addCardPayment(payment: NewCardPayment)
    suspend fun updateCardPayment(id: String, patch: CardPaymentPatch)
    suspend fun deleteCardPayment(id: String)

    // Gastos
    suspend fun transactions(from: LocalDate, to: LocalDate): List<Transaction>
    suspend fun transaction(id: String): Transaction?

    /** Busca [text] en comercio o notas (y el monto exacto si es un número) en todos los meses; más recientes primero. */
    suspend fun searchTransactions(text: String): List<Transaction>
    suspend fun addTransaction(tx: NewTransaction)
    suspend fun updateTransaction(id: String, patch: TransactionPatch)
    suspend fun deleteTransaction(id: String)

    // Captura automática y bandeja de revisión
    suspend fun ingestCapture(
        householdId: String,
        merchant: String,
        amount: Double,
        capturedAt: Instant,
        cardLast4: String?,
        source: TxSource,
        raw: String?,
    ): IngestResult

    suspend fun pendingTransactions(): List<Transaction>
    suspend fun confirmTransaction(id: String, cardId: String, categoryId: String?)

    // Estados de cuenta
    suspend fun importStatement(
        cardId: String,
        summary: StatementImportSummary,
        movements: List<ImportMovement>,
        installments: List<ImportInstallment>,
    ): ImportResult

    // Pagos en efectivo / transferencia
    suspend fun manualPayments(from: Instant, toExclusive: Instant): List<ManualPayment>
    suspend fun manualPayment(id: String): ManualPayment?

    /** "Pagado a" de los pagos ya registrados (más recientes primero, con repetidos), para sugerirlos. */
    suspend fun payees(): List<String>
    suspend fun addManualPayment(payment: NewManualPayment)
    suspend fun updateManualPayment(id: String, patch: ManualPaymentPatch)
    suspend fun deleteManualPayment(id: String)

    // Préstamos entre personas (aparte de los gastos)
    suspend fun loans(): List<Loan>
    suspend fun loanRepayments(): List<LoanRepayment>
    suspend fun addLoan(loan: NewLoan)
    suspend fun deleteLoan(id: String)

    /** Perdonar saca el préstamo de lo que se debe; reabrirlo lo devuelve. */
    suspend fun setLoanForgiven(id: String, forgiven: Boolean)
    suspend fun addLoanRepayment(repayment: NewLoanRepayment)
    suspend fun updateLoanRepayment(id: String, patch: LoanRepaymentPatch)
    suspend fun deleteLoanRepayment(id: String)

    /** Ingreso mensual opcional, guardado en los datos de la cuenta (no en la base); null si no lo ha dicho. */
    suspend fun monthlyIncome(): Double?
    suspend fun setMonthlyIncome(amount: Double)

    /** Si Resumen muestra «Puedes gastar hoy»; oculto mientras no se active. Va en la cuenta, igual que la web. */
    suspend fun showAllowance(): Boolean
    suspend fun setShowAllowance(show: Boolean)

    // Metas de ahorro
    suspend fun savingsGoals(): List<SavingsGoal>
    suspend fun addSavingsGoal(goal: NewSavingsGoal)
    suspend fun setGoalSaved(id: String, saved: Double)
    suspend fun deleteSavingsGoal(id: String)

    // Evidencias (bucket privado `evidence`)
    suspend fun uploadEvidence(path: String, bytes: ByteArray, mimeType: String)
    suspend fun deleteEvidence(path: String)

    /** URL firmada y temporal para ver una evidencia. */
    suspend fun evidenceUrl(path: String): String
}
