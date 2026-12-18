package mx.finanzas.pareja.domain

import kotlinx.datetime.LocalDate
import mx.finanzas.pareja.data.Category
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.TxStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class MonthSummaryTest {
    private fun tx(amount: Double, category: String?, status: TxStatus = TxStatus.CONFIRMED) = Transaction(
        id = "t$amount$category", householdId = "h", ownerId = "u", categoryId = category, merchant = "x",
        amount = amount, occurredAt = LocalDate(2026, 12, 1), status = status,
    )

    @Test
    fun `suma solo lo confirmado y cuenta lo pendiente aparte`() {
        val summary = monthSummary(
            "diciembre de 2026",
            listOf(tx(300.0, "k1"), tx(100.0, "k2"), tx(50.0, "k1", TxStatus.PENDING_REVIEW)),
            listOf(Category("k1", "Súper"), Category("k2", "Comida")),
        )
        assertEquals(formatMxn(400.0), summary.total)
        assertEquals(2, summary.count)
        assertEquals(1, summary.pendingReview)
        assertEquals(listOf("Súper" to 75, "Comida" to 25), summary.top.map { it.label to it.pct })
    }

    @Test
    fun `muestra como maximo las categorias del resumen`() {
        val categories = (1..9).map { Category("k$it", "C$it") }
        val items = (1..9).map { tx(it * 10.0, "k$it") }
        assertEquals(SUMMARY_CATEGORIES, monthSummary("mes", items, categories).top.size)
    }
}
