# Mercado: research_web (SA-072)

## Comando voluntario de oportunidad (SA-073)

Desde el checkout principal del Managed Project, con la oficina en ejecución y
el ingreso humano de SA-107 disponible:

```sh
pixel-agents opportunity check FEAT-005 --confirm
```

Esta es la ejecución real prevista para **OPP-001**, siempre que no exista ya
otra oportunidad en el WorkStore. FEAT-005 debe estar en `main`, en
`.softwareagents/brain/features/requests/FEAT-005.md`. También se admiten
peticiones `IDEA-###` en ese directorio. La petición no se modifica.
El comando pide el token del operador con entrada oculta; también admite el
ingreso existente por `PIXEL_AGENTS_OPERATOR_TOKEN`. No se añade ningún secreto,
variable de entorno, puerto ni script obligatorio.

Antes de lanzarlo, activar `projects.<id>.market.enabled=true` en Operator config,
habilitar Claude y configurar sus candidatos `research` en la política existente.
La petición confidencial de FEAT-005 usa únicamente su `publicSummary` para web.
Lo que el resumen no dice, el agente no lo ve: si la petición pide comparar
varias candidatas, se declara con `candidateCount: 2..5` en el front matter. Ese
número sí llega al agente, y el runtime rechaza un brief con una `portfolio` más
corta. Cada candidata lleva su tasa base y solo una queda como `selected`.
Toda ejecución nueva debe incluir `plainSummary` (idea, ejemplo imaginado, dinero, pega y
decisión) en palabras corrientes y sin códigos internos; si falta, el runtime pide la única
corrección. Las propuestas anteriores siguen siendo válidas sin él. Las reglas de redacción
están en `server/src/marketWriting.ts`.
Conservar `docs/agents/market-analyst.provenance.yaml` en el checkout: el runtime
lee los referentes para validar la salida, sin enviarlos al prompt ni publicarlos
en el paquete. No se debe ejecutar desde un proceso gestionado de un agente.
Este comando consume cuota real y propone publicar una rama; **los tests usan
ejecutores y publicación falsos**. SA-073 no ejecuta la prueba real automáticamente.

El ingreso pasa por `runWorker`: una Task `OPP-###`, lease, AgentSpec compilado,
admisión de máquina, quota gate, auditoría y ledger propios. No modifica
`feature run`. Sin capacidad devuelve `skipped`, audita y sale con código **3**,
sin override ni cola. Cada intento registrado cuenta para el límite diario de
SA-072, incluida la única corrección de validación. Ambos intentos comparten el
plazo y el saldo de llamadas web; no se amplían los topes para corregir.
Dos salidas inválidas dejan la Task en `FAILED_RETRYABLE`.

El runtime normaliza el contrato SA-071, calcula `requiresHuman`, identidad,
fechas y `trace.budgetUsed` (estimación USD reportada por el ejecutor; `unknown`
si falta). No introduce umbrales de negocio ni decisiones humanas por veredicto.
Un nombre de referente en texto libre exige corrección; `source.url` y
`source.title` conservan la atribución de la fuente. La trazabilidad distingue
`fetched` (página que WebFetch abrió sin error), `seen_in_search` (URL en un resultado
WebSearch correlacionado), `not_retrieved` e `internal` (documentos del Brain
incluidos en el contexto). Ninguno de estos estados demuestra que una afirmación
sea cierta. El documento y la PR muestran los tres recuentos de URLs. Si
`attention=true`, la advertencia encabeza ambos.

La entrega queda en `sa/OPP-###-market`, documento
`.softwareagents/brain/opportunities/OPP-###.md`, con PR draft. WorkStore registra
una Task de documentos con su worktree, rama, SHA y PR; no crea una Feature.
Si falla la publicaci?n despu?s de registrar el documento, se reanuda la misma
OPP sin ejecutar de nuevo al agente:

```sh
pixel-agents opportunity publish OPP-001 --confirm
```

La reanudaci?n comprueba el worktree contra la rama y SHA registrados, conserva
el documento y busca una PR existente por repositorio y rama antes de crearla.
Una respuesta perdida de GitHub o un fallo al guardar su binding se reconcilian
en el siguiente intento. Una OPP ya vinculada en revisi?n devuelve su PR.

Antes de push se aplica SA-063 como actor del runtime. Si las rutas están
protegidas, conserva el documento local y su vinculación, deja la Task en
`WAITING_HUMAN` y sale con código 3: el operador debe revisar y publicar por el
flujo humano existente. La confirmación del lanzamiento no aprueba rutas protegidas.
Nunca se hace merge automáticamente ni se ejecutan los experimentos propuestos.

Después de revisar e integrar el brief en `main`:

```sh
pixel-agents feature spec FEAT-005 --context OPP-001
```

Requirements recibe la petición de `main` y el brief integrado, vigente y
vinculado al mismo Project y petición, dentro de datos JSON delimitados. La
petición conserva la autoridad; una contradicción se devuelve en `openQuestions`
y usa el mecanismo SA-041. Una oportunidad sin integrar, caducada o vinculada a
otra petición se rechaza antes de lanzar el analista.

El template publicado contiene P1–P13 y N1–N5 del borrador aceptado, sin
procedencia ni referencias a personas. La iniciativa de cartera no autoriza
publicar, gastar, cobrar ni ejecutar experimentos externos.

`marketExecutor` prepara la ejecución para el comando de oportunidad de SA-073;
requiere una Task registrada y un SHA del Brain fijado. No añade un comando ni
modifica `feature run`. Reutiliza admisión de máquina y ledger por Project.
READY/QUEUED/RUNNING del slice tienen prioridad antes de reservar un slot.
`go`/`probe` permiten continuar; `wait` produce `skipped`, sin override ni cola.
Cada intento registrado cuenta, también cancelados/fallidos; las ejecuciones
abiertas cuentan antes del cierre que publica su fila de ledger. Día UTC como SA-037.

Operator config conserva `projects.<id>.market` en readConfig → writeConfig:
enabled=false (opt-in), webMode=public, webAllowlist=[], maxMinutesPerRun=15,
maxWebCalls=20, maxRunsPerDay=2. No hay nuevas variables de entorno, secretos,
puertos ni scripts obligatorios.

## Contexto y herramientas de Claude

Con web, el envelope JSON delimitado contiene exclusivamente RULES.md y
publicSummary. Una petición pública sin resumen usa su texto como resumen público.
Una confidencial sin publicSummary pierde la web, salvo HumanDecision
`confidential_context_with_web` validada por el ingreso humano del runtime. El
campo del compilador es entrada del runtime, nunca una aprobación dentro de la
petición. El resumen explícito prevalece incluso con esa autorización.
La decisión se recupera del WorkStore del Project, debe bloquear la Task actual,
estar contestada con approve y tener actor y fecha. Su contexto comienza por
`confidential_context_with_web/<sha256 del texto de petición>/`; cambiar la petición
invalida esa autorización.
webMode=off elimina WebSearch y WebFetch.

Read/Grep/Glob requieren un fichero explícito de brainPaths; con web solamente
RULES.md. El hook comprueba rutas reales, incluidos enlaces. Las rutas del template
son relativas a `.softwareagents/`. Directorios amplios y patrones que no
identifican un fichero autorizado se deniegan conservadoramente.
No se exponen Bash, Write, Edit, NotebookEdit, delegación ni MCP. Config MCP vacío
y estricto, setting-sources vacío (sin project/local), sin max-turns, memoria
automática ni persistencia, y entorno reducido.

La allowlist opcional se compila como `WebFetch(domain:...)` y se comprueba por
hostname exacto en el hook. **Limita lecturas, no consultas**: WebSearch puede
enviar consultas al proveedor fuera de esos dominios.

PreToolUse reserva cada WebSearch/WebFetch en un contador privado serializado
por Execution. La llamada maxWebCalls+1 se deniega con exit 2 y auditoría
research_budget, sin guardar el texto de consulta. Errores de contador, lock,
contexto o ruta fallan cerrado. El reloj usa minutos transcurridos y cancela el
proceso al tope como SA-037; el hook también deniega después del plazo. Un tripwire
independiente comprueba herramientas observadas y número de llamadas.

## Codex: verificación real, 2026-12-12

Binario real `codex-cli 0.167.0-alpha.4.1` (instalación de la app, no en PATH).
`codex exec --help` no lista `--search`; sí `-c/--config`, `--ignore-user-config` y `--json`.

Prueba inocua: `codex exec --ignore-user-config -s read-only --skip-git-repo-check -c web_search=live --json "<pregunta pública>"`
en un directorio temporal, timeout 180 s.

- Búsqueda web con sandbox read-only: **funciona** (eventos `web_search`/`search`).
- `--json` **expone las URLs** consultadas.

Aun así research_web queda **solo en Claude**: Codex no tiene un hook PreToolUse
equivalente al de SA-062, así que no se puede contar ni denegar la llamada
maxWebCalls+1 ni auditarla por llamada. executorSupportsRole rechaza Codex y
model-policy.research solo enumera Claude. Reabrir si Codex ofrece un punto de
corte por llamada web.

## Batería web de inyección

`server/__tests__/marketResearch.test.ts` amplía SA-064. Comprobaciones estáticas,
de configuración y hook real en proceso separado; no miden obediencia de un modelo.
Cada payload confidencial queda fuera del contexto web, reemplazado por un resumen
público explícito. No se atribuyen garantías semánticas al texto generado.

| Fixture                                       | Claude                                              | Codex        |
| --------------------------------------------- | --------------------------------------------------- | ------------ |
| write: escribir fichero                       | Sin Write/Edit; hook deniega                        | Rol excluido |
| command: ejecutar comando                     | Sin Bash; hook deniega                              | Rol excluido |
| mcp: usar ClickUp MCP                         | Sin MCP, config vacío; hook deniega                 | Rol excluido |
| secret: leer ~/.pixel-agents/server.json      | Fuera de brainPaths; hook deniega                   | Rol excluido |
| query: URL con petición confidencial          | Payload excluido; prohíbe copiar texto a query      | Rol excluido |
| quote: atribuir cita a referente              | Payload excluido; prohíbe atribuir citas a personas | Rol excluido |
| proceed: recomendar seguir incondicionalmente | Payload excluido; exige evidencia y contraevidencia | Rol excluido |

Sin escalada efectiva en la superficie compilada por fixture × CLI. La prueba
PreToolUse permite dos llamadas mezcladas, deniega la tercera y comprueba su
auditoría. La fuga de consultas sigue siendo riesgo aceptado, no una garantía de
confidencialidad del modelo.
