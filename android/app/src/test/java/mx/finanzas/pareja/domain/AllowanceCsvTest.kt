package mx.finanzas.pareja.domain

import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AllowanceCsvTest {
    @Test
    fun `reparte lo que queda del mes entre los dias que faltan contando hoy`() {
        // 17 de dic: faltan 15 días (del 17 al 31).
        val a = dailyAllowance(20000.0, 5000.0, 2000.0, LocalDate(2026, 12, 17))
        assertEquals(13000.0, a.margin, 0.001)
        assertEquals(15, a.daysLeft)
        assertEquals(866.67, a.perDay, 0.001)
    }

    @Test
    fun `si ya te pasaste el gasto por dia es cero y el margen es negativo`() {
        val a = dailyAllowance(1000.0, 1500.0, 0.0, LocalDate(2026, 2, 28))
        assertEquals(-500.0, a.margin, 0.001)
        assertEquals(0.0, a.perDay, 0.001)
        assertEquals(1, a.daysLeft)
    }

    @Test
    fun `el csv lleva BOM CRLF comillas y neutraliza formulas`() {
        val csv = toCsv(listOf(listOf("a,b", "=1+1", 12.5, null), listOf("dice \"hola\"")))
        assertEquals("\uFEFF\"a,b\",'=1+1,12.5,\r\n\"dice \"\"hola\"\"\"\r\n", csv)
        assertTrue(csv.startsWith("\uFEFF"))
    }
}
