package mx.finanzas.pareja.ui.search

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.SuggestionChip
import androidx.compose.foundation.clickable
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.finanzas.pareja.data.FinanceRepository
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.userMessage
import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import mx.finanzas.pareja.domain.SUGGESTION_LOOKBACK_DAYS
import mx.finanzas.pareja.domain.pushHistory
import mx.finanzas.pareja.domain.removeHistory
import mx.finanzas.pareja.domain.searchSuggestions
import mx.finanzas.pareja.domain.formatDateEs
import mx.finanzas.pareja.domain.formatMxn
import mx.finanzas.pareja.ui.components.EmptyState
import mx.finanzas.pareja.ui.components.ErrorText
import mx.finanzas.pareja.ui.components.GlassCard

private const val DEBOUNCE_MS = 300L
private const val MIN_CHARS = 2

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

data class SearchUiState(
    val query: String = "",
    val history: List<String> = emptyList(),
    /** Comercios que más usas (o ideas generales) para tocar y buscar. */
    val ideas: List<String> = searchSuggestions(emptyList()),
    /** null = aún no se busca (menos de [MIN_CHARS] letras). */
    val results: List<Transaction>? = null,
    val message: String? = null,
)

/** Busca comercio, nota o monto exacto en todos los meses, con una pausa para no consultar por cada letra. */
class SearchViewModel(
    private val repo: FinanceRepository,
    private val userId: String,
    private val today: LocalDate,
    private val store: SearchHistoryStore,
) : ViewModel() {
    private val _state = MutableStateFlow(SearchUiState(history = store.load()))
    val state: StateFlow<SearchUiState> = _state.asStateFlow()
    private var job: Job? = null

    init {
        // Las ideas salen de tus gastos de los últimos 90 días; si no se pueden leer quedan las generales.
        viewModelScope.launch {
            try {
                val mine = repo.transactions(today.minus(SUGGESTION_LOOKBACK_DAYS, DateTimeUnit.DAY), today).filter { it.ownerId == userId }
                _state.update { it.copy(ideas = searchSuggestions(mine.map { tx -> tx.merchant })) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
            }
        }
    }

    fun removeFromHistory(term: String) {
        val next = removeHistory(_state.value.history, term)
        store.save(next)
        _state.update { it.copy(history = next) }
    }

    fun setQuery(text: String) {
        _state.update { it.copy(query = text) }
        job?.cancel()
        if (text.trim().length < MIN_CHARS) {
            _state.update { it.copy(results = null, message = null) }
            return
        }
        job = viewModelScope.launch {
            delay(DEBOUNCE_MS)
            try {
                val found = repo.searchTransactions(text)
                // Se recuerda solo lo que dio resultados, ya con la pausa: no cada letra tecleada.
                val history = if (found.isEmpty()) _state.value.history else pushHistory(_state.value.history, text).also(store::save)
                _state.update { it.copy(results = found, history = history, message = null) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(message = userMessage(e)) }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchScreen(
    vm: SearchViewModel,
    userId: String,
    memberNames: Map<String, String>,
    onEdit: (String) -> Unit,
    onBack: () -> Unit,
) {
    val state by vm.state.collectAsStateWithLifecycle()
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Buscar") },
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver") }
                },
            )
        },
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(
                value = state.query, onValueChange = vm::setQuery, label = { Text("Comercio, nota o monto") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
            )
            ErrorText(state.message)
            val results = state.results
            when {
                results == null -> SuggestionsPanel(state.history, state.ideas, onPick = vm::setQuery, onRemove = vm::removeFromHistory)
                results.isEmpty() -> EmptyState(title = "Sin resultados", subtitle = "Prueba con otra palabra o el monto exacto.")
                else -> LazyColumn(contentPadding = PaddingValues(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(results, key = { it.id }) { tx ->
                        val mine = tx.ownerId == userId
                        GlassCard(Modifier.fillMaxWidth(), onClick = if (mine) ({ onEdit(tx.id) }) else null) {
                            Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column(Modifier.weight(1f)) {
                                    Text(tx.merchant, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                    val owner = if (mine) "" else " · de ${memberNames[tx.ownerId] ?: "tu pareja"}"
                                    Text(
                                        formatDateEs(tx.occurredAt) + owner, fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                                    )
                                }
                                Text(formatMxn(tx.amount), fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Con el campo vacío: tus últimas búsquedas (se pueden quitar) e ideas para tocar. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SuggestionsPanel(history: List<String>, ideas: List<String>, onPick: (String) -> Unit, onRemove: (String) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
    Text("Escribe al menos $MIN_CHARS letras o un monto exacto.", color = muted)
    if (history.isNotEmpty()) {
        Text("RECIENTES", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = muted)
        history.forEach { term ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(term, Modifier.weight(1f).clickable { onPick(term) }.padding(vertical = 12.dp))
                IconButton(onClick = { onRemove(term) }) { Icon(Icons.Filled.Close, contentDescription = "Quitar $term del historial") }
            }
        }
    }
    Text("IDEAS", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = muted)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ideas.forEach { idea -> SuggestionChip(onClick = { onPick(idea) }, label = { Text(idea) }) }
    }
}
