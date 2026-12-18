package mx.finanzas.pareja.ui.transactions

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import mx.finanzas.pareja.data.Card
import mx.finanzas.pareja.data.Category
import mx.finanzas.pareja.data.FinanceRepository
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.userMessage
import mx.finanzas.pareja.domain.TxSort
import mx.finanzas.pareja.domain.filterAndSort
import mx.finanzas.pareja.domain.monthBounds
import mx.finanzas.pareja.domain.pushHistory
import mx.finanzas.pareja.domain.removeHistory
import mx.finanzas.pareja.domain.searchSuggestions
import mx.finanzas.pareja.ui.dashboard.Scope

data class TransactionsUiState(
    val year: Int,
    val month: Int,
    val scope: Scope = Scope.MINE,
    val items: List<Transaction> = emptyList(),
    val cards: List<Card> = emptyList(),
    val categories: List<Category> = emptyList(),
    /** Filtro por tarjeta (null = todas) y orden de los movimientos; por defecto, por fecha. */
    val cardFilter: String? = null,
    val sort: TxSort = TxSort.DATE,
    /** Texto del buscador de comercio (solo el mes que ves, según Míos/Ambos). */
    val query: String = "",
    val history: List<String> = emptyList(),
    /** Sube cada vez que se toca la lupa del título, para enfocar el campo. */
    val focusTick: Int = 0,
    val loading: Boolean = true,
    val error: String? = null,
)

class TransactionsViewModel(
    private val repo: FinanceRepository,
    private val userId: String,
    private val today: LocalDate,
    private val historyStore: SearchHistoryStore? = null,
) : ViewModel() {
    private val _state = MutableStateFlow(
        TransactionsUiState(year = today.year, month = today.monthNumber, history = historyStore?.load().orEmpty()),
    )
    val state: StateFlow<TransactionsUiState> = _state.asStateFlow()

    private var monthItems: List<Transaction> = emptyList()

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val (from, to) = monthBounds(_state.value.year, _state.value.month)
                monthItems = repo.transactions(from, to)
                val cards = repo.cards()
                val categories = repo.categories()
                _state.update { it.copy(cards = cards, categories = categories, loading = false) }
                publish()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = userMessage(e)) }
            }
        }
    }

    fun setScope(scope: Scope) {
        _state.update { it.copy(scope = scope, cardFilter = null) }
        publish()
    }

    fun setCardFilter(cardId: String?) {
        _state.update { it.copy(cardFilter = cardId) }
        publish()
    }

    fun setQuery(text: String) {
        _state.update { it.copy(query = text) }
        publish()
    }

    fun focusSearch() = _state.update { it.copy(focusTick = it.focusTick + 1) }

    /** Al salir del campo se recuerda lo buscado, solo si encontró algo: no cada letra tecleada. */
    fun rememberQuery() {
        val s = _state.value
        if (s.query.trim().length < 2 || s.items.isEmpty()) return
        updateHistory(pushHistory(s.history, s.query))
    }

    fun removeFromHistory(term: String) = updateHistory(removeHistory(_state.value.history, term))

    /** Comercios que más repites en el mes (o ideas generales si hay pocos), para tocar y buscar. */
    fun ideas(): List<String> = searchSuggestions(monthItems.filter { it.ownerId == userId }.map { it.merchant }, 5)

    private fun updateHistory(next: List<String>) {
        historyStore?.save(next)
        _state.update { it.copy(history = next) }
    }

    fun setSort(sort: TxSort) {
        _state.update { it.copy(sort = sort) }
        publish()
    }

    fun previousMonth() = shiftMonth(-1)
    fun nextMonth() = shiftMonth(1)

    fun delete(id: String) {
        val target = monthItems.firstOrNull { it.id == id } ?: return
        if (target.ownerId != userId) return
        viewModelScope.launch {
            try {
                repo.deleteTransaction(id)
                load()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(error = userMessage(e)) }
            }
        }
    }

    private fun shiftMonth(delta: Int) {
        val index = _state.value.year * 12 + (_state.value.month - 1) + delta
        _state.update { it.copy(year = index / 12, month = index % 12 + 1) }
        load()
    }

    private fun publish() {
        val scope = _state.value.scope
        val visible = if (scope == Scope.MINE) monthItems.filter { it.ownerId == userId } else monthItems
        _state.update { s ->
            val needle = s.query.trim()
            val matching = if (needle.isEmpty()) visible else visible.filter { it.merchant.contains(needle, ignoreCase = true) }
            s.copy(items = filterAndSort(matching, s.cardFilter, s.sort))
        }
    }
}

/** Historial corto de búsquedas, en SharedPreferences privadas (solo en este teléfono). */
class SearchHistoryStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("search_history", Context.MODE_PRIVATE)
    private val serializer = ListSerializer(String.serializer())

    fun load(): List<String> =
        runCatching { Json.decodeFromString(serializer, prefs.getString("items", "[]").orEmpty()) }.getOrDefault(emptyList())

    fun save(items: List<String>) {
        prefs.edit().putString("items", Json.encodeToString(serializer, items)).apply()
    }
}
