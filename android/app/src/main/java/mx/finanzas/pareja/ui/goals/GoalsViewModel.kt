package mx.finanzas.pareja.ui.goals

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import mx.finanzas.pareja.data.FinanceRepository
import mx.finanzas.pareja.data.NewSavingsGoal
import mx.finanzas.pareja.data.SavingsGoal
import mx.finanzas.pareja.data.userMessage
import mx.finanzas.pareja.domain.GoalDraft
import mx.finanzas.pareja.domain.GoalField
import mx.finanzas.pareja.domain.parseAmount

data class GoalsUiState(
    val goals: List<SavingsGoal> = emptyList(),
    val loading: Boolean = true,
    val message: String? = null,
    val errors: Map<GoalField, String> = emptyMap(),
    /** Se enciende al crear una meta, para limpiar y cerrar el formulario. */
    val created: Boolean = false,
)

class GoalsViewModel(
    private val repo: FinanceRepository,
    private val userId: String,
    private val householdId: String,
    private val today: LocalDate,
) : ViewModel() {
    private val _state = MutableStateFlow(GoalsUiState())
    val state: StateFlow<GoalsUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        write { }
    }

    fun create(draft: GoalDraft) {
        when (val result = draft.validate(today)) {
            is GoalDraft.Result.Invalid -> _state.update { it.copy(errors = result.errors, created = false) }
            is GoalDraft.Result.Valid -> write {
                repo.addSavingsGoal(NewSavingsGoal(householdId, userId, result.name, result.target, result.due))
                _state.update { it.copy(errors = emptyMap(), created = true) }
            }
        }
    }

    fun deposit(goal: SavingsGoal, amountText: String) {
        if (goal.ownerId != userId) return
        val amount = parseAmount(amountText)
        if (amount == null || amount <= 0) {
            _state.update { it.copy(message = "Escribe cuánto vas a abonar.") }
            return
        }
        write { repo.setGoalSaved(goal.id, goal.savedAmount + amount) }
    }

    fun delete(goal: SavingsGoal) {
        if (goal.ownerId != userId) return
        write { repo.deleteSavingsGoal(goal.id) }
    }

    fun consumeCreated() = _state.update { it.copy(created = false) }

    /** Ejecuta [action] y vuelve a leer las metas; cualquier fallo se muestra sin cerrar la pantalla. */
    private fun write(action: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                action()
                _state.update { it.copy(goals = repo.savingsGoals(), loading = false, message = null) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, message = userMessage(e)) }
            }
        }
    }
}
