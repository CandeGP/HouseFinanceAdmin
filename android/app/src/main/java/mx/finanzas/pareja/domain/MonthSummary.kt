package mx.finanzas.pareja.domain

import kotlin.math.roundToInt
import mx.finanzas.pareja.data.Category
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.TxStatus

const val SUMMARY_CATEGORIES = 6

/** Una fila del resumen: categoría, monto ya formateado y porcentaje del total. */
data class SummaryRow(val label: String, val amount: String, val pct: Int)

/** Resumen del mes para compartir como imagen: lo gastado, en qué y cuánto queda por revisar. */
data class MonthSummary(
    val title: String,
    val total: String,
    val count: Int,
    val pendingReview: Int,
    val top: List<SummaryRow>,
)

fun monthSummary(title: String, items: List<Transaction>, categories: List<Category>): MonthSummary {
    val confirmed = items.filter { it.status == TxStatus.CONFIRMED }
    return MonthSummary(
        title = title,
        total = formatMxn(confirmed.sumOf { it.amount }),
        count = confirmed.size,
        pendingReview = items.size - confirmed.size,
        top = spendingByCategory(items, categories).take(SUMMARY_CATEGORIES)
            .map { SummaryRow(it.label, formatMxn(it.total), it.pct.roundToInt()) },
    )
}
