package mx.finanzas.pareja.domain

import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import mx.finanzas.pareja.data.Loan
import mx.finanzas.pareja.data.LoanDirection
import mx.finanzas.pareja.data.PaymentMethod
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LoanRepaymentSuggestionsTest {
    private fun raw(title: String?, text: String) =
        RawNotification("com.bancomer.mbanking", title, text, Instant.parse("2026-12-17T12:00:00Z"))

    private fun view(id: String, person: String, amount: Double, on: LocalDate, direction: LoanDirection = LoanDirection.LENT) =
        LoanView(Loan(id, "h", "u1", person, direction, amount, on, PaymentMethod.TRANSFER), emptyList())

    @Test
    fun `detecta quien envia y cuanto en los formatos comunes`() {
        assertEquals(
            IncomingTransfer("JUAN PEREZ", 300.0),
            parseIncomingTransfer(raw("BBVA", "Recibiste una transferencia de JUAN PEREZ por \$300.00")),
        )
        assertEquals(
            IncomingTransfer("Ana López", 1250.5),
            parseIncomingTransfer(raw("Ana López te envió \$1,250.50", "Revisa tu cuenta")),
        )
    }

    @Test
    fun `un cobro no es transferencia`() {
        assertNull(parseIncomingTransfer(raw("BBVA", "Compra por \$300.00 en OXXO con tu tarjeta")))
    }

    @Test
    fun `sugiere el prestamo abierto mas antiguo de esa persona y respeta el monto`() {
        val views = listOf(
            view("nuevo", "Juan", 500.0, LocalDate(2026, 12, 1)),
            view("viejo", "Juan Pérez", 400.0, LocalDate(2026, 11, 1)),
            view("debes", "Juan", 900.0, LocalDate(2026, 10, 1), LoanDirection.BORROWED),
        )
        assertEquals("viejo", suggestRepayment(IncomingTransfer("JUAN PEREZ", 300.0), views)?.loan?.id)
        assertNull(suggestRepayment(IncomingTransfer("JUAN PEREZ", 600.0), views)) // más de lo que falta
        assertNull(suggestRepayment(IncomingTransfer("MARIA", 100.0), views))
    }
}
