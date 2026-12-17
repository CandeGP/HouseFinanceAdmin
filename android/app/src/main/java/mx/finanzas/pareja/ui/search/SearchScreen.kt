package mx.finanzas.pareja.ui.search

import androidx.compose.foundation.layout.Arrangement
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
import mx.finanzas.pareja.domain.formatDateEs
import mx.finanzas.pareja.domain.formatMxn
import mx.finanzas.pareja.ui.components.EmptyState
import mx.finanzas.pareja.ui.components.ErrorText
import mx.finanzas.pareja.ui.components.GlassCard

private const val DEBOUNCE_MS = 300L
private const val MIN_CHARS = 2

data class SearchUiState(
    val query: String = "",
    /** null = aún no se busca (menos de [MIN_CHARS] letras). */
    val results: List<Transaction>? = null,
    val message: String? = null,
)

/** Busca comercio, nota o monto exacto en todos los meses, con una pausa para no consultar por cada letra. */
class SearchViewModel(private val repo: FinanceRepository) : ViewModel() {
    private val _state = MutableStateFlow(SearchUiState())
    val state: StateFlow<SearchUiState> = _state.asStateFlow()
    private var job: Job? = null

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
                _state.update { it.copy(results = found, message = null) }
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
                results == null -> Text("Escribe al menos $MIN_CHARS letras o un monto exacto.", color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f))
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
