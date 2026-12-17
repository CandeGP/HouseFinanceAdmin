package mx.finanzas.pareja.domain

import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import kotlinx.datetime.plus
import kotlin.math.max
import kotlin.math.roundToLong

/** Metas de ahorro: cuánto falta y cuánto apartar. Las quincenas cierran el día 15 y el último día del mes. */
private const val FIRST_QUINCENA_END = 15

private fun lastDayOf(year: Int, month: Int): LocalDate =
    LocalDate(year, month, 1).plus(1, DateTimeUnit.MONTH).minus(1, DateTimeUnit.DAY)

/** Cierres de quincena después de [today] y hasta [due] (inclusive). */
fun quincenasLeft(today: LocalDate, due: LocalDate): Int {
    if (due <= today) return 0
    var count = 0
    var year = today.year
    var month = today.monthNumber
    while (year < due.year || (year == due.year && month <= due.monthNumber)) {
        for (end in listOf(LocalDate(year, month, FIRST_QUINCENA_END), lastDayOf(year, month))) {
            if (end > today && end <= due) count += 1
        }
        if (month == 12) { year += 1; month = 1 } else month += 1
    }
    return count
}

data class SetAside(
    val remaining: Double,
    val done: Boolean,
    val overdue: Boolean,
    val quincenas: Int,
    val perQuincena: Double,
    val perMonth: Double,
)

private fun round2(value: Double) = (value * 100).roundToLong() / 100.0

/** Lo que falta y cuánto apartar por quincena (y por mes) para llegar a la fecha. */
fun setAside(target: Double, saved: Double, due: LocalDate, today: LocalDate): SetAside {
    val remaining = round2(max(0.0, target - saved))
    val quincenas = quincenasLeft(today, due)
    val done = remaining == 0.0
    // Vencida y sin cumplir: todo lo que falta cuenta para la siguiente quincena.
    val perQuincena = if (done) 0.0 else round2(remaining / max(1, quincenas))
    return SetAside(remaining, done, overdue = !done && due <= today, quincenas, perQuincena, round2(perQuincena * 2))
}

enum class GoalField { NAME, TARGET, DUE }

data class GoalDraft(val name: String, val targetText: String, val due: LocalDate?) {
    sealed interface Result {
        data class Valid(val name: String, val target: Double, val due: LocalDate) : Result
        data class Invalid(val errors: Map<GoalField, String>) : Result
    }

    fun validate(today: LocalDate): Result {
        val errors = mutableMapOf<GoalField, String>()
        val clean = name.trim()
        val amount = parseAmount(targetText)
        if (clean.isEmpty() || clean.length > 60) errors[GoalField.NAME] = "Ponle un nombre de hasta 60 letras."
        if (amount == null || amount <= 0) errors[GoalField.TARGET] = "Escribe cuánto quieres juntar."
        if (due == null || due <= today) errors[GoalField.DUE] = "Elige una fecha futura."
        return if (errors.isEmpty()) Result.Valid(clean, amount!!, due!!) else Result.Invalid(errors)
    }
}
