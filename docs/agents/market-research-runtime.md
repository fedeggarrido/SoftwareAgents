# Mercado: research_web (SA-072)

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
