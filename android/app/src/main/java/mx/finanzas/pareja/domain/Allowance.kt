package mx.finanzas.pareja.domain

import kotlinx.datetime.DateTimeUnit
import kotlinx.datetime.LocalDate
import kotlinx.datetime.minus
import kotlinx.datetime.plus
import kotlin.math.roundToLong

/** «Puedes gastar hoy»: lo que queda del ingreso del mes entre los días que faltan (igual que la web). */
data class Allowance(
    /** Ingreso menos lo ya gastado y lo comprometido; puede ser negativo. */
    val margin: Double,
    /** Por día, contando hoy; nunca negativo. */
    val perDay: Double,
    val daysLeft: Int,
)

private fun round2(value: Double) = (value * 100).roundToLong() / 100.0

// shortcut: todo lo gastado cuenta el día que se hizo (también compras a meses), no por mensualidad; afinar si hace ruido.
fun dailyAllowance(income: Double, spent: Double, committed: Double, today: LocalDate): Allowance {
    val lastDay = LocalDate(today.year, today.monthNumber, 1).plus(1, DateTimeUnit.MONTH).minus(1, DateTimeUnit.DAY).dayOfMonth
    val daysLeft = lastDay - today.dayOfMonth + 1
    val margin = round2(income - spent - committed)
    return Allowance(margin, if (margin > 0) round2(margin / daysLeft) else 0.0, daysLeft)
}
