# Opportunity check (manual)

Checklist de una página para usar **a mano antes de escribir una petición de producto** (fase A del agente de Mercado, [ADR-0006](../../docs/adr/0006-agente-de-mercado.md)). No la ejecuta ningún agente. Los campos coinciden con el MarketBrief para que, si llega la fase B, se puedan comparar.

En la versión manual se omiten los campos que solo rellena el runtime: `key`, `projectId`, `createdAt`, `retrievalStatus`, `requiresHuman` y `trace`.

Reglas al rellenarla:

- Cada cifra lleva moneda, periodo y clase: **observada**, **estimada**, **supuesta** o **desconocida**. Las observadas llevan además su fuente.
- Busca con el mismo esfuerzo evidencia a favor y en contra.
- Opiniones, halagos, encuestas de intención y respuestas de un modelo de lenguaje no son evidencia de demanda.
- Nada de tácticas de presión ni dark patterns, tampoco en los experimentos.
- Marca cualquier acción con efectos externos (contactar personas, publicar, gastar, crear cuentas, recoger datos personales). Esas las haces tú, nunca el sistema.

---

**Petición:** `FEAT-###` / `IDEA-###` · **Fecha:** AAAA-MM-DD · **Válido hasta:** AAAA-MM-DD

## Alcance (`scope`)

- Pregunta que quiero contestar:
- Dentro de alcance:
- Fuera de alcance:
- Mercados:

## Preguntas (P1–P13)

| #   | Pregunta                                                                                                                                                     | Respuesta | Clase o evidencia |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | ----------------- |
| P1  | ¿Quién compra, quién paga, por qué canal se vende y quién cierra la venta? ¿Hay un comprador identificable? (`buyer`)                                        |           |                   |
| P2  | ¿Qué se vende, en una frase como si ya existiera (máx. 160 caracteres)? ¿Qué **no** incluye? (`offer`)                                                       |           |                   |
| P3  | ¿Quién sufre el problema y cuál es su dolor? ¿Qué usa hoy en su lugar, incluido no hacer nada? (`problem.who`, `problem.pain`, `problem.currentAlternative`) |           |                   |
| P4  | ¿Qué hechos pasados o compromisos de tiempo, dinero o reputación lo apoyan? (`evidence`, `kind: behavior` o `commitment`)                                    |           |                   |
| P5  | ¿Qué segmento concreto es la puerta de entrada? (`buyer.segment`)                                                                                            |           |                   |
| P6  | Si funciona en ese segmento, ¿cómo llega a más compradores y se hace fácil de encontrar y elegir?                                                            |           |                   |
| P7  | ¿Cuál es el argumento de valor? ¿Qué precio supongo y qué objeción de precio espero? ¿Qué haría antes que bajar el precio? (`value`)                         |           |                   |
| P8  | ¿Cómo se sostiene además de cómo arranca (margen, caja, cobros e impagos) en escenarios pesimista, base y optimista? ¿Qué horizonte uso? (`sustainability`)  |           |                   |
| P9  | ¿Todas las cifras tienen moneda, periodo y clase?                                                                                                            |           |                   |
| P10 | ¿Qué evidencia hay **en contra**? Si no encontré nada, ¿qué 3 búsquedas hice? (`evidence`, `noCounterEvidence`)                                              |           |                   |
| P11 | ¿Qué fortalezas tiene la propuesta (antes que sus debilidades)? Si la demanda aún no existe, ¿cuánto costaría crearla?                                       |           |                   |
| P12 | ¿Cuál es la suposición más arriesgada y el experimento más barato que podría refutarla? (`riskiestAssumption`, `experiments`)                                |           |                   |
| P13 | ¿La venta y la entrega pueden repetirse sin depender de una persona?                                                                                         |           |                   |
| N1  | ¿Cuál es la tasa base (supervivencia del sector y país, distribución real de ingresos)? ¿Qué anécdota estoy descartando?                                     |           |                   |
| N2  | ¿Qué condición escrita, fijada antes de lanzar, hace que la apuesta se abandone o pivote?                                                                    |           |                   |
| N3  | ¿Cuál es el tope de gasto de este experimento y el colchón de caja que no se toca?                                                                           |           |                   |
| N4  | ¿Esta decisión se puede deshacer? Si no (inventario, contratos, reputación), pasa por Fede.                                                                  |           |                   |
| N5  | ¿Comparte canal, plataforma o riesgo con otras apuestas de la cartera?                                                                                       |           |                   |

## Evidencia (`evidence`)

| Id    | A favor / en contra | Afirmación | Tipo (comportamiento, compromiso, dato de mercado, opinión) | Fuente | Limitaciones | Apoyo (directo, indirecto, débil) |
| ----- | ------------------- | ---------- | ----------------------------------------------------------- | ------ | ------------ | --------------------------------- |
| EV-01 |                     |            |                                                             |        |              |                                   |

## Experimento (`experiments`)

- Hipótesis:
- Método:
- Métrica, umbral de éxito y umbral para parar:
- Duración (días) y coste (horas y dinero, con clase):
- Efectos externos (contactar personas, publicar, gastar, crear cuentas, datos personales):
- Materiales en borrador (textos, landing, mensajes; no se publican ni se envían sin que tú lo hagas):

## Criterios para parar (`killCriteria`)

-

## Recomendación (`recommendation`)

- Veredicto: **seguir** (`proceed`) · **seguir con cambios** (`proceed_with_changes`) · **probar antes** (`test_first`) · **aparcar** (`park`)
- Motivos, con referencias a la evidencia:
- Alternativas (obligatorias si no es «seguir»):
- Incertidumbre: baja · media · alta
- ¿Riesgo serio que merece atención? (no hay comprador identificable, domina la evidencia en contra…):

## Principios usados (`principleRefs`)

- P…

## Dudas abiertas (`openQuestions`)

-
