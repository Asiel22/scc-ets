## HU001 Registro y sincronización de infracciones

**Descripción**
Como oficial de tránsito, quiero capturar infracciones con la placa, seleccionar un motivo de infracción, adjuntar fotos tomadas por la cámara como evidencia y obtener la ubicación de la evidencia de infracción. Requiero que la infracción se envíe a la SSC, en caso de no contar con conexión a internet, se debe guardar la infracción localmente hasta que se recupera la conexión (una vez recuperada la conexión se envía). Requiero que el sistema me alerte si un vehículo debe ser inmovilizado, si tiene reporte de robo o adeudos después de guardar la infracción.

**Servicio Asociado**
SRV1.1

**Criterios de aceptación**
- Si todos los campos se encuentran llenos, y se encuentra con conexión a internet, se deberá enviar la infracción al servidor central.
- Si no se encuentran todos los campos llenos no se puede guardar y/o enviar la infracción.
- Se debe permitir al oficial seguir capturando infracciones cuando no hay conexión.

---

## HU002 Autenticación y control de sesión

**Descripción**
Como Oficial de Tránsito autorizado, quiero iniciar sesión de forma segura con mi placa y contraseña, garantizando el acceso en un único dispositivo a la vez manteniendo la sesión durante 8 horas. Al iniciar sesión por primera vez debo actualizar la contraseña preliminar por una contraseña segura.

**Servicio Asociado**
SRV1.3

**Criterios de aceptación**
- Al dar los datos correctos de placa y contraseña, se crea un variable de sesión, y se elimina cualquier otra sesión activa.
- Si la nueva contraseña cumple con las restricciones de una contraseña (caracteres especiales, mayúsculas, longitud, etc.), se deberá actualizar su contraseña, y se emitirá un mensaje de éxito.

---

## HU003 Solicitud y priorización de grúa

**Descripción**
Como oficial de tránsito, quiero poder solicitar una grúa cuando la infracción lo amerite, la grúa debe ser asignada automáticamente según la ubicación. Y quiero conocer el estado de mi solicitud (pendiente, en camino, asignado, etc.), así como los datos de la grúa.
En caso de que no se encuentre disponible la llegada de una grúa dentro de 15 minutos. Debo ser notificado del retraso, y dado la opción de crear un temporizador de 2 horas como recordatorio (en caso de que se involucre un inmovilizador).

**Servicio Asociado**
SRV1.2

**Criterios de aceptación**
- Al finalizar la solicitud, se emite una notificación a la grúa del arrastre.
- El sistema deberá priorizar la solicitud primeramente por el tipo de infracción y secundariamente por la cercanía de la grúa.
- Para la gestión de las solicitudes, la prioridad es la siguiente: Tipo de infracción (parquímetros, cajones de servicios especiales, cajones para residentes con permiso), cercanía geográfica. Si existen dos solicitudes con la misma infracción y distancia, se asignará la grúa a la solicitud que entró primero al sistema.
- Se pueden visualizar datos asociados a la grúa.
- Se puede ver el estado de solicitud de la grúa.
- Si no hay disponibilidad de grúas, se deberá iniciar un temporizador en caso de que involucre un inmovilizador. De lo contrario solamente se deberá notificar del retraso.
- Al terminar el temporizador, deberá existir la opción de volver a solicitar una grúa. Este ya no será posible retrasar.

---

## HU004 Recordatorio de seguimiento de grúa

**Descripción**
Como oficial de tránsito en espera, requiero que después de colocar un inmovilizador al vehículo, poder configurar un recordatorio si no hay grúas disponibles durante los primeros 15 minutos de haberla solicitado, para asegurar que el vehículo no sea retirado por el conductor y poder atender otras tareas mientras espero a la grúa.

**Servicio Asociado**
SRV1.4

**Criterios de aceptación**
- La opción de crear un recordatorio aparece si una grúa tarda más de 15 minutos en llegar.
- Permite activar un temporizador de 2 horas como recordatorio.
- Notifica al oficial con la ubicación y detalles de la infracción al finalizar el tiempo.

---

## HU005 Recibir solicitudes de apoyo de agentes de medio ambiente

**Descripción**
Como oficial de tránsito, quiero recibir notificaciones cuando un oficial de medio ambiente solicite apoyo cercano, para acudir a terminar el proceso de infracción correspondiente.

**Servicio Asociado**
SRV1.5

**Criterios de aceptación**
- Recibe notificaciones de solicitud de apoyo enviadas por oficiales de medio ambiente (vía API).
- Cuando el oficial selecciona la opción "Aceptar apoyo", el sistema debe trazar una ruta hacia el oficial de medio ambiente y notificar al oficial de medio ambiente que la ayuda está en camino.

---

## HU006 Búsqueda y visualización de infracciones

**Descripción**
Como administrador del SCC, quiero realizar búsquedas de infracciones combinando múltiples criterios (AND) y tener dos modos de visualización (resumida y detallada) para localizar una infracción rápidamente y acceder a los detalles (incluyendo placa, fecha, ubicación, motivo, evidencias, y si se encuentra en depósito) cuando sea necesario.

**Servicio Asociado**
SRV2.1

**Criterios de aceptación**
- La búsqueda permite combinar múltiples filtros (AND).
- Existe una vista resumida con placa, fecha y ubicación.
- Existe una vista detallada con más información de la infracción (placa, fecha, ubicación, motivo, evidencias, si se encuentra en depósito, etc).

---

## HU007 Modificación de infracciones

**Descripción**
Como administrador del SCC, quiero corregir errores mínimos en la información de una infracción, tales como errores en la placa (máximo 2-3 caracteres si la evidencia lo permite), también poder anular infracciones que lo requieran, siempre bajo un proceso de autorización. Cada cambio se registra para que sea posible realizar una auditoría.

**Servicio Asociado**
SRV2.1

**Criterios de aceptación**
- Permite correcciones menores en la placa (e.g., 2-3 caracteres).
- La anulación de una infracción requiere autorización.
- Se genera un registro de auditoría.

---

## HU008 Auditoría de cambios de una infracción

**Descripción**
Como administrador del SCC, quiero consultar el historial de modificaciones de cualquier infracción para saber exactamente qué datos se modificaron, fecha, hora, y quién realizó el cambio, asegurando la trazabilidad y autorización a sus correspondientes.

**Servicio Asociado**
SRV2.2

**Criterios de aceptación**
- Se registra y muestra la información de: qué se modificó, cuándo y por quién.

---

## HU009 Generación de carpeta de evidencias

**Descripción**
Como administrador del SCC, quiero crear automáticamente una carpeta de evidencias (como zip) directamente desde la vista detallada de una infracción, para almacenar de forma estructurada toda la información y archivos multimedia relacionados (fotografías).

**Servicio Asociado**
SRV2.3

**Criterios de aceptación**
- La carpeta de evidencias se genera desde la vista de la infracción. Que incluye información de la infracción, y las evidencias fotográficas.

---

## HU010 Visualización de estadísticas de infracciones

**Descripción**
Como administrador del SCC, quiero un módulo de estadísticas e indicadores clave (KPIs) para visualizar información agregada y clara sobre la incidencia, tipos, ubicaciones y tendencias de las infracciones, además de una gráfica por cada categoría principal, para permitir analizar el panorama general, identificar patrones críticos y soportar la toma de decisiones estratégicas.

**Servicio Asociado**
SRV2.4

**Criterios de aceptación**
- El sistema provee un módulo para visualizar las estadísticas e indicadores clave.
- Gráfica: Infracciones por zona (identificar puntos claves donde más infracciones de realizan).
- Gráfica: Infracciones por edad (Identificar qué grupo de edad es el más afectado).
- Gráfica: Infracciones por tipo (Identificar el tipo de infracción que más se comete).

---

## HU011 Recepción de infracciones desde SEMOVI

**Descripción**
Como SEMOVI, quiero transmitir los datos para generar nuevas infracciones al SCC, estos deberán ser validados y registrados en el sistema de infracciones del SSC.

**Servicio Asociado**
SRV3.1

**Criterios de aceptación**
- El SCC valida y registra correctamente la infracción recibida.

---

## HU012 Registro de arrastre y recepción de evidencias de Grúas

**Descripción**
Como operador de grúa, quiero realizar el registro de arrastre, capturando el estado inicial del vehículo y las evidencias del traslado, con el fin de asegurar la trazabilidad del proceso. Para asociar correctamente la infracción, el sistema debe comunicar los datos de la infracción original y los datos del vehículo.

**Servicio Asociado**
SRV3.2

**Criterios de aceptación**
- El SCC asocia y almacena correctamente las evidencias recibidas con la infracción.
- El sistema debe presentar un checklist obligatorio que incluya el estado de cristales, carrocería, luces y objetos visibles, asegurando que el registro sea exhaustivo antes de iniciar el traslado.
- El sistema debe enviar una notificación al SCC para actualizar el estatus a "En traslado/Entrada a depósito".

---

## HU013 Reporte de capacidad de depósito

**Descripción**
Como SSC, quiero conocer la ocupación actual de cada corralón, para optimizar la asignación de grúas y evitar la saturación de los depósitos.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando se realice la consulta al sistema, se debe mostrar la capacidad disponible de los depósitos cercanos.

---

## HU014 Registro de ingreso a depósito

**Descripción**
Como encargado de corralón, quiero registrar el ingreso de un vehículo y generar un folio de entrada asociado a la placa, para llevar una trazabilidad del vehículo.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando el vehículo entra al depósito, se genera el registro, entonces el sistema debe validar que el folio sea único y que un mismo número de placa no pueda tener dos folios de ingreso.

---

## HU015 Gestión de egreso y actualización de estatus

**Descripción**
Como encargado de corralón, quiero registrar la salida de un vehículo, para que el sistema de la SSC sepa que el auto ya no se encuentra en el corralón.

**Servicio Asociado**
SRV3.3

**Criterios de aceptación**
- Cuando se confirma el egreso, el estatus del vehículo se actualiza a "Fuera de depósito".

---

## HU016 Consulta de datos estadísticos para SEMOVI

**Descripción**
Como sistema de SEMOVI, quiero solicitar y recibir datos brutos de infracciones (sin agrupar) para poder realizar análisis estadísticos e independientes fuera de la plataforma SCC.

**Servicio Asociado**
SRV3.4

**Criterios de aceptación**
- La consulta devuelve los datos de infracciones sin agrupar.

---

## HU017 Comunicación de líneas de captura con Finanzas

**Descripción**
Como SSC, quiero solicitar las líneas de captura de pago a la Secretaría de Finanzas brindando los datos de la placa y el motivo de la infracción, para permitir que el ciudadano realice el pago correspondiente de la sanción de forma correcta.

**Servicio Asociado**
SRV3.5

**Criterios de aceptación**
- Se recibe la línea de captura de forma correcta entre los sistemas.

---

## HU018 Consulta de pagos pendientes e historial y pagos

**Descripción**
Como conductor, quiero consultar mi historial completo de infracciones y el estado de sus pagos correspondientes.

**Servicio Asociado**
SRV4.1

**Criterios de aceptación**
- Muestra un listado de pagos pendientes.
- Muestra un listado del historial completo de infracciones.

---

## HU019 Envío y seguimiento de quejas

**Descripción**
Como conductor, quiero tener un mecanismo para presentar una queja si considero que una infracción no tiene evidencias suficientes, y poder consultar el estatus de mi queja para hacer un seguimiento.

**Servicio Asociado**
SRV4.2

**Criterios de aceptación**
- Permite el registro de una queja.
- Muestra el estatus actual (Recibida, En revisión, Resuelta).
- El estatus de la queja se actualiza correctamente.

---

## HU020 Notificación de nuevas infracciones

**Descripción**
Como conductor, quiero ser notificado (vía web) cada vez que se registre una nueva infracción asociada a mis datos vehiculares, asegurando que siempre tenga un conocimiento oportuno de la multa.

**Servicio Asociado**
SRV4.3

**Criterios de aceptación**
- Notifica a través de un aviso en la plataforma web.
- Envía un correo de notificación a la dirección registrada. (opcional a realizar)

---

## HU021 Solicitud de apoyo desde Medio Ambiente

**Descripción**
Como oficial de medio ambiente, quiero enviar una solicitud de apoyo al oficial de tránsito a través del sistema, para que un oficial de tránsito acuda a finalizar un proceso de infracción.

**Servicio Asociado**
SRV1.5

**Criterios de aceptación**
- El sistema debe capturar automáticamente su ubicación.
- El sistema debe confirmar al agente que su solicitud ha sido enviada y está en espera de asignación.