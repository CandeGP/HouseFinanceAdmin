package mx.finanzas.pareja.ui.goals

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.atStartOfDayIn
import kotlinx.datetime.toLocalDateTime
import mx.finanzas.pareja.data.SavingsGoal
import mx.finanzas.pareja.domain.GoalDraft
import mx.finanzas.pareja.domain.GoalField
import mx.finanzas.pareja.domain.formatDateEs
import mx.finanzas.pareja.domain.formatMxn
import mx.finanzas.pareja.domain.setAside
import mx.finanzas.pareja.ui.components.EmptyState
import mx.finanzas.pareja.ui.components.ErrorText
import mx.finanzas.pareja.ui.components.GlassCard
import mx.finanzas.pareja.ui.components.UsageBar

/** Metas de ahorro: cuánto falta y cuánto apartar por quincena. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GoalsScreen(vm: GoalsViewModel, userId: String, today: LocalDate, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    var name by remember { mutableStateOf("") }
    var target by remember { mutableStateOf("") }
    var due by remember { mutableStateOf<LocalDate?>(null) }
    var picking by remember { mutableStateOf(false) }
    val deposits = remember { mutableStateMapOf<String, String>() }

    LaunchedEffect(state.created) {
        if (state.created) {
            name = ""; target = ""; due = null
            vm.consumeCreated()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Metas de ahorro") },
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver") }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            Modifier.padding(padding).fillMaxSize(),
            contentPadding = PaddingValues(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = name, onValueChange = { name = it }, label = { Text("Meta (ej. Vacaciones)") },
                        isError = GoalField.NAME in state.errors, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = target, onValueChange = { target = it }, label = { Text("Cuánto quieres juntar") },
                        isError = GoalField.TARGET in state.errors, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedButton(onClick = { picking = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(due?.let { "Para el ${formatDateEs(it)}" } ?: "Para cuándo")
                    }
                    state.errors.values.firstOrNull()?.let { ErrorText(it) }
                    ErrorText(state.message)
                    Button(onClick = { vm.create(GoalDraft(name, target, due)) }, modifier = Modifier.fillMaxWidth()) { Text("Crear meta") }
                }
            }
            if (state.goals.isEmpty() && !state.loading) {
                item {
                    EmptyState(
                        title = "Aún no tienes metas",
                        subtitle = "Crea una y te decimos cuánto apartar cada quincena.",
                    )
                }
            }
            items(state.goals, key = { it.id }) { goal ->
                GoalCard(
                    goal = goal,
                    mine = goal.ownerId == userId,
                    today = today,
                    deposit = deposits[goal.id].orEmpty(),
                    onDepositChange = { deposits[goal.id] = it },
                    onDeposit = { vm.deposit(goal, deposits[goal.id].orEmpty()); deposits[goal.id] = "" },
                    onDelete = { vm.delete(goal) },
                )
            }
        }
    }

    if (picking) {
        val todayMillis = today.atStartOfDayIn(TimeZone.UTC).toEpochMilliseconds()
        val pickerState = rememberDatePickerState(
            initialSelectedDateMillis = (due ?: today).atStartOfDayIn(TimeZone.UTC).toEpochMilliseconds(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis > todayMillis // solo fechas futuras
            },
        )
        DatePickerDialog(
            onDismissRequest = { picking = false },
            confirmButton = {
                TextButton(onClick = {
                    pickerState.selectedDateMillis?.let { due = Instant.fromEpochMilliseconds(it).toLocalDateTime(TimeZone.UTC).date }
                    picking = false
                }) { Text("Aceptar") }
            },
            dismissButton = { TextButton(onClick = { picking = false }) { Text("Cancelar") } },
        ) { DatePicker(state = pickerState) }
    }
}

@Composable
private fun GoalCard(
    goal: SavingsGoal,
    mine: Boolean,
    today: LocalDate,
    deposit: String,
    onDepositChange: (String) -> Unit,
    onDeposit: () -> Unit,
    onDelete: () -> Unit,
) {
    val plan = setAside(goal.targetAmount, goal.savedAmount, goal.dueOn, today)
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(goal.name, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("${formatMxn(goal.savedAmount)} de ${formatMxn(goal.targetAmount)}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }
            UsageBar((goal.savedAmount / goal.targetAmount).toFloat().coerceIn(0f, 1f), Modifier.padding(vertical = 8.dp))
            Text(
                when {
                    plan.done -> "¡Meta cumplida!"
                    plan.overdue -> "Venció el ${formatDateEs(goal.dueOn)}: faltan ${formatMxn(plan.remaining)}"
                    else -> "Para el ${formatDateEs(goal.dueOn)}: aparta ${formatMxn(plan.perQuincena)} por quincena (faltan ${formatMxn(plan.remaining)})"
                },
                fontSize = 13.sp,
                color = if (plan.overdue) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.72f),
            )
            if (mine) {
                Row(
                    Modifier.fillMaxWidth().padding(top = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (!plan.done) {
                        OutlinedTextField(
                            value = deposit, onValueChange = onDepositChange, label = { Text("Abonar") }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f),
                        )
                        TextButton(onClick = onDeposit) { Text("Abonar") }
                    } else {
                        Text("", Modifier.weight(1f))
                    }
                    TextButton(onClick = onDelete) { Text("Borrar", color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }
}
