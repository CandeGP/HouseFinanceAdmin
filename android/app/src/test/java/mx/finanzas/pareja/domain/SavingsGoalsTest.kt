package mx.finanzas.pareja.domain

import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SavingsGoalsTest {
    private val today = LocalDate(2026, 12, 17)

    @Test
    fun `cuenta los cierres de quincena hasta la fecha incluso al cruzar el anio`() {
        assertEquals(1, quincenasLeft(today, LocalDate(2026, 12, 31)))
        assertEquals(2, quincenasLeft(today, LocalDate(2027, 1, 15)))
        assertEquals(5, quincenasLeft(today, LocalDate(2027, 2, 28)))
        assertEquals(0, quincenasLeft(today, today))
    }

    @Test
    fun `reparte lo que falta entre las quincenas y una meta vencida pide todo ya`() {
        val plan = setAside(15000.0, 3000.0, LocalDate(2027, 2, 28), today)
        assertEquals(12000.0, plan.remaining, 0.001)
        assertEquals(5, plan.quincenas)
        assertEquals(2400.0, plan.perQuincena, 0.001)
        assertEquals(4800.0, plan.perMonth, 0.001)

        val late = setAside(1000.0, 400.0, LocalDate(2026, 12, 1), today)
        assertTrue(late.overdue)
        assertEquals(600.0, late.perQuincena, 0.001)
        assertTrue(setAside(100.0, 100.0, LocalDate(2027, 1, 1), today).done)
    }

    @Test
    fun `valida nombre monto y fecha futura`() {
        val future = LocalDate(2027, 1, 1)
        assertTrue(GoalDraft(" ", "100", future).validate(today) is GoalDraft.Result.Invalid)
        assertTrue(GoalDraft("Viaje", "0", future).validate(today) is GoalDraft.Result.Invalid)
        assertTrue(GoalDraft("Viaje", "100", today).validate(today) is GoalDraft.Result.Invalid)
        val ok = GoalDraft(" Viaje ", "100", future).validate(today) as GoalDraft.Result.Valid
        assertEquals("Viaje", ok.name)
    }
}
