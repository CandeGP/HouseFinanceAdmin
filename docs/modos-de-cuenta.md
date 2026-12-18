# Modos de cuenta: plan

Estado: **plan, sin implementar**. Las migraciones de producción necesitan permiso explícito de la persona dueña del proyecto.

## Los tres modos

| Modo | Quién | Qué cambia |
|---|---|---|
| Familia | 2 personas en un hogar | Lo que ya existe: gastos y tarjetas propias, vista Míos/Ambos, cobros divididos y préstamos entre los dos. |
| Solo | 1 persona | Lo que ya existe: sin pareja, sin "Dividir cobro" en el menú del +. |
| Solo y amigos | 1 persona + invitados | Como Solo, pero puede invitar amigos para compartir gastos: cobros divididos y adeudos con aviso al amigo. |

## Lo que ya existe y se reutiliza

- Hogares (`households`, `members`), invitaciones con código de un solo uso (`create_invite`, `accept_invite`) y el modo Solo.
- Cobros divididos y préstamos dentro del hogar (`loans`, "Dividir cobro"). La pantalla "Amigos" de hoy es una lista de personas con su saldo (te deben / debes), **sin cuenta propia**: el amigo no recibe nada.
- El menú del + oculta "Dividir cobro" en modo Solo.

## Lo que falta (todo requiere diseño y permiso)

1. **Amistades entre hogares.** Hoy todo se ve por hogar (RLS por `household_id`). Para "Solo y amigos" hace falta una relación entre dos hogares distintos, sin abrir el resto de los datos:
   - Tabla `friendships` (`id`, `requester_household`, `addressee_household`, `status` pendiente/aceptada, `created_at`) y RPC `invite_friend` / `accept_friend` con el mismo código de un solo uso y vencimiento de 7 días.
   - RLS: cada hogar solo ve sus filas de `friendships`.
2. **Cobros compartidos entre amigos.** Una tabla `shared_charges` (`id`, `from_household`, `to_household`, `amount`, `concept`, `status`, `created_at`) visible solo para esos dos hogares. El amigo ve el cobro y lo acepta o lo rechaza; nunca ve los gastos ni las tarjetas del otro.
3. **Aviso al amigo.** Notificación de "X te cobra $N":
   - Android: FCM (hoy no está configurado).
   - PWA en iPhone: Web Push (pausado hasta probar en un iPhone real).
   - Mientras tanto: una bandeja dentro de la app con el cobro pendiente.
4. **Selector de modo** en Cuenta, con el texto de lo que cambia al elegir cada uno, y los tutoriales de cada modo.
5. **Pruebas**: pgTAP de las políticas RLS nuevas (que un hogar no lea datos de otro), y pruebas de las reglas de estado de un cobro.

## Orden sugerido

1. Migración `friendships` y sus políticas, con pruebas pgTAP (necesita Docker para correrlas).
2. RPC de invitación y aceptación; pantalla "Amigos" en web y Android.
3. `shared_charges` y la pantalla de cobros recibidos y enviados, con bandeja interna.
4. Notificaciones (FCM y Web Push) cuando exista el entorno para probarlas.

## Riesgos

- RLS entre hogares es la parte delicada: un error expone datos de otra persona. Cada política lleva prueba que intenta leer lo ajeno.
- Sin Web Push probado en iPhone no hay aviso inmediato; la bandeja interna lo cubre.
- Las migraciones en producción no se aplican sin el permiso explícito de la persona dueña del proyecto.
