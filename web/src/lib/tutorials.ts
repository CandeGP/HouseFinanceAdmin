// Solo lo que la web ya hace; cada pantalla nueva agrega aquí su guía (misma redacción que Android).
export const TUTORIALS = [
  {
    title: "Registrar un gasto",
    summary: "Anota un gasto en segundos.",
    steps: [
      "Toca el botón + y elige Nuevo gasto.",
      "Escribe el monto y el comercio.",
      "Elige la tarjeta y la categoría.",
      "Toca Guardar gasto. Aparece en Gastos.",
    ],
  },
  {
    title: "Corregir o borrar un gasto",
    summary: "Cambia cualquier dato de lo ya registrado.",
    steps: [
      "Ve a Gastos y toca el gasto. Solo puedes editar los tuyos.",
      "Cambia lo que haga falta y toca Guardar gasto.",
      "Para borrarlo, baja y toca Eliminar gasto.",
    ],
  },
  {
    title: "Copiar un ticket",
    summary: "Ten la foto a la vista mientras capturas.",
    steps: [
      "Toca + y elige Escanear ticket.",
      "Toma una foto o elígela de tu fototeca.",
      "Copia los datos mirando la foto.",
      "Guarda. La foto no se sube ni se guarda.",
    ],
  },
  {
    title: "Registrar un pago en efectivo o transferencia",
    summary: "Con su fecha, hora y comprobante.",
    steps: [
      "Ve a Gastos, pestaña Efectivo, y toca Registrar pago.",
      "Escribe el monto, el concepto, la fecha y la hora.",
      "Adjunta el comprobante si lo tienes.",
      "Toca Guardar pago. Lo ves en la pestaña Efectivo.",
    ],
  },
  {
    title: "Registrar una tarjeta",
    summary: "Para ver cuánto debes y cuándo pagar.",
    steps: [
      "Ve a Tarjetas y toca Agregar tarjeta.",
      "Escribe el apodo y los últimos 4 dígitos. Nunca guardamos el número completo.",
      "Indica el día de corte, el día de pago y el límite.",
      "Toca Guardar tarjeta.",
    ],
  },
  {
    title: "Pagar una tarjeta",
    summary: "Registra el abono para que tu saldo se actualice.",
    steps: [
      "Ve a Tarjetas y, en la tarjeta que pagaste, toca Pagar.",
      "Revisa el monto, la fecha y si fue transferencia o efectivo.",
      "Toca Guardar pago. El corte queda marcado como pagado.",
    ],
  },
  {
    title: "Importar un estado de cuenta",
    summary: "Trae los cargos de tu PDF y evita duplicados.",
    steps: [
      "Ve a Tarjetas y toca Subir estado de cuenta.",
      "Elige el PDF original del banco y revisa a qué tarjeta pertenece.",
      "Revisa los cargos que faltan; desmarca los que no quieras.",
      "Toca Importar. Lo que ya tenías registrado no se duplica.",
    ],
  },
  {
    title: "Compras a meses",
    summary: "Mira cuánto pagarás de mensualidades.",
    steps: [
      "Al registrar un gasto, elige A meses e indica cuántas mensualidades.",
      "Ve a Gastos y abre la pestaña A meses.",
      "Ahí ves el total de cada mes y cuántas mensualidades te faltan.",
    ],
  },
  {
    title: "Presupuestos por categoría",
    summary: "Ponte un tope mensual y mira cómo vas.",
    steps: [
      "Ve a Cuenta y entra a Presupuestos por categoría.",
      "Toca una categoría y escribe tu tope del mes.",
      "La barra avisa al llegar al 80% y al pasarte.",
    ],
  },
  {
    title: "Préstamos y dividir cobros",
    summary: "Lleva lo que te deben y lo que debes.",
    steps: [
      "Ve a Cuenta y entra a Préstamos y amigos.",
      "Toca Nuevo préstamo, o Dividir cobro para repartir algo con tu pareja.",
      "Toca a la persona para abonar, liquidar o mandarle un recordatorio.",
    ],
  },
  {
    title: "Cobros por revisar",
    summary: "Aprueba lo que se detectó en tu teléfono Android.",
    steps: [
      "La captura automática de avisos solo existe en Android.",
      "Si hay cobros pendientes, el Resumen te avisa.",
      "Elige tarjeta y categoría y toca Aprobar, o Descartar.",
    ],
  },
  {
    title: "Cambiar la apariencia",
    summary: "Oscuro, claro o minimal.",
    steps: ["Ve a Cuenta y busca Apariencia.", "Toca el tema que prefieras. Se aplica al instante en este equipo."],
  },
  {
    title: "Instalar en tu iPhone",
    summary: "Para abrirla como una app.",
    steps: ["Abre esta página en Safari.", "Toca el botón Compartir.", "Elige «Agregar a inicio».", "Ábrela desde el icono nuevo."],
  },
];
