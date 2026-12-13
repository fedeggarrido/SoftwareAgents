# Fork modules (company / SoftwareAgents)

> Read before touching boardWatcher, worker, executors, company panels or AgentSpec. Moved verbatim from CLAUDE.md.

## Módulos del fork (company)

El flujo de trabajo Claude ↔ Codex está en [AGENTS.md](../../AGENTS.md). Estos módulos
proyectan Sessions y trabajo observado en Pixel Office; no constituyen por sí
solos las entidades Agent / AgentSpec de SoftwareAgents ni conceden permisos.

**ClickUp (backlog humano):** para escribir en ClickUp usa la API REST
(`https://api.clickup.com/api/v2`) con el token personal del operador SOLO en la
variable de entorno `CLICKUP_TOKEN`: nunca en ficheros, commits, logs, memoria ni
prompts de Codex. El conector MCP de ClickUp tiene un tope de 100 llamadas/día y se
agota en una jornada de QA; la REST solo limita ~100 peticiones/minuto. El MCP sirve
para lecturas puntuales.

### Runtime (`server/src/`)

- Agentless experimental (SA-100): `agentless.ts` contiene búsqueda determinista,
  localización sin herramientas, diffs acotados y validación secuencial en worktrees
  aislados. El worker reutiliza su admisión y registro por fase; si no pasa ningún
  candidato vuelve a Developer. Solo `bugfix` S y opt-in del Operator; apagado por
  defecto. `eval --variant agentless` permite comparar coste y tasa con SA-094.
  No se adopta sin menor coste por resuelta y tasa no inferior; comandos y límites
  en [evals](../evals.md#variante-agentless-sa-100-experimental).

- `techLeadRuntime.ts`, `techLeadResearch.ts`, `techLeadExecution.ts` y `techLead.ts`
  (SA-156) ejecutan el Tech Lead tras aprobar requisitos. Reutilizan web-scout,
  Researcher, adapters, validación de citas y presupuesto de Research. Cada llamada
  pasa por admisión de modelo/cuota/slots del Operator y registra ejecución y consumo.
  El scout recibe una consulta pública fija. Idea, requisitos, manifiesto,
  restricciones y evidencia entran al bloque JSON no confiable del compilador.
  Tech Lead recibe la síntesis y extractos acotados con los mismos IDs y citas
  verificadas. La bibliografía original se conserva con la decisión humana.
  Tech Lead usa Claude sin herramientas, con QUALITY_RULES y la regla de justificar
  tendencias. Compara dos o tres stacks completos y sus costes, madurez, encaje,
  aprendizaje, riesgos y ecosistema. Los precios y las cifras requieren fragmentos
  literales verificados, con moneda y unidades, o muestran «sin dato verificado».
- Arquitectura hexagonal por defecto (SA-158): `projectArchitectureTemplate.ts` y
  `pixel-agents project scaffold FEAT-### --confirm` crean domain, application,
  adapters/in, adapters/out y composition tras aceptar el stack, sin sobrescribir
  archivos; el marcador `.softwareagents/hexagonal.json` se escribe el último y activa
  la regla `eslint-rules/hexagonal-boundaries.mjs` (política en `hexagonal-policy.json`).
  `projectBoundaryReview.ts` revalida el SHA revisado y `reviewPasses.ts` convierte
  cada violación de capas en hallazgo mayor que bloquea la aprobación. Si Architect
  propone otra arquitectura, `architectureDecisions.ts` abre una decisión humana con
  el ADR propuesto; el diseño queda bloqueado hasta que el humano responda.
- Tests por proyecto (SA-163): `projectTestProfile.ts` detecta, solo leyendo
  manifiestos, el tipo (web, API, CLI, librería) y los runners ya presentes
  (Vitest/Jest/node:test, Playwright, pytest, cargo, go). `agentCompiler.ts` añade a
  developer, integrations y qa-author las capas exigidas por criterio (unitarios;
  e2e con navegador y capturas y barrido de diseño en web; contrato en API/CLI).
  Un `bin` declarado gana a React (CLIs con Ink); en monorepos se leen los
  `workspaces`. El barrido de diseño aplica a cada proyecto las mismas reglas que
  esta app (14 px, 44 px, contraste, nombres accesibles): es una decisión de producto.
  Las dependencias de test que faltan se informan, nunca se instalan; se detectan
  en la rama principal del proyecto, así que siguen «faltando» hasta integrarse.
  `pixel-agents project tests` muestra el perfil. El resultado de las pruebas ya se
  ve en la oficina mediante el estado de CI de cada propuesta.
- Integraciones externas (SA-159) añade `agents/templates/integrations.yaml` con el
  mismo perfil `branch_write`, herramientas y flujo de ejecución que Developer.
  `integrationConstants.ts` compila la política de clientes, resiliencia, contratos
  y credenciales. `workerSupport.ts` conserva la identidad del rol al ejecutarlo.
  La regla determinista de `integrationCatalog.ts` asigna a `integrations` toda
  tarea `code` cuyas `changeZones` intersecten `src/adapters/out/**`, incluidas zonas
  amplias y adaptadores locales. Cada tarea del rol declara `externalServices`,
  una lista de identificadores únicos en kebab-case, y la ruta exacta del catálogo
  en `changeZones`. Architect y Developer validan la misma política.
  El catálogo es `<brain>/integrations.yaml`, una lista YAML con `service`, `port`,
  `auth`, `limits` y `owner` por servicio. `auth` describe el método de autenticación.
  Las credenciales se obtienen mediante configuración del proyecto o gestor de secretos.
  Su ausencia equivale a una lista vacía antes de la primera integración.
  El guard exige una entrada completa por servicio declarado y rechaza altas sin
  declarar. Solo el archivo exacto recibe permiso de escritura de metadatos del
  runtime, sujeto también a las rutas protegidas del operador.
  `integrationDecisions.ts` compara los servicios con el catálogo versionado de la
  rama base de la feature, o de la rama por defecto. Agrupa los nuevos en una
  decisión atómica vinculada a la declaración inmutable y al SHA del diseño.
  Antes del lease o del executor, `prepareDeveloperRequest` abre o reutiliza esa
  decisión y deja la tarea en `WAITING_HUMAN`. `HumanDecisions` exige ingress humano
  para responder o reconciliar. La aprobación permite relanzar explícitamente.
  La denegación conserva el bloqueo de ejecución y requiere replantear la tarea.
  El agente mantiene el catálogo y propone unificar clientes duplicados. Nunca
  crea cuentas ni claves reales. El acceso autorizado conserva los límites de
  herramientas y permisos de Developer.
- `projectStack.ts` guarda la propuesta y bibliografía en el esquema Human Decision.
  La decisión bloquea la tarea de Architect y conserva el SHA de los requisitos.
  `humanDecisions.ts` proyecta la opción humana elegida como ADR «Aceptado».
  Antes de responder, el ADR tiene estado «Propuesto». Ambos viven en `brain/adr`
  de la rama de requisitos vinculada. La proyección se escribe mediante rename
  atómico y se recupera desde la decisión durable después de un fallo.
  `architecturePolicy.ts` exige una respuesta humana antes de lanzar Architect,
  comprueba el gate antes de reservar su lease, slot o ejecución,
  entrega solo el handoff acotado de Research sin citas ni bibliografía,
  consume únicamente su ADR derivado exacto y lo incorpora a la publicación
  existente del diseño. `adrPaths.ts` comparte numeración y ubicación con Architect.
  La migración de reservas conserva las reservas históricas como `architecture`
  y distingue las de `stack` bajo la misma unicidad por proyecto.
  La arquitectura hexagonal se declara compatible, con implementación en SA-158.
  Los proyectos con diseño registrado conservan su flujo al repetir la aprobación.
  La aprobación WS se confirma al quedar persistida y la investigación continúa
  con su propio estado de reintento mientras la petición mantiene abierto el WorkStore.

- `githubHosting.ts` y `githubCommand.ts` (SA-146) crean el alojamiento desde Nuevo
  proyecto y el panel Proyecto. GitHub CLI aporta cuenta y organizaciones sin
  transferir credenciales a la UI. Confirmación humana de un solo uso, visibilidad
  privada inicial y recuperación del envío con nueva confirmación. Comandos con
  timeout e inyección de runner para pruebas. Requiere `gh` conectado mediante
  `gh auth login` y una identidad Git para el primer commit.

- `featurePlan.ts` y `featurePlanProjection.ts` (SA-111) proyectan el FeatureSpec,
  TechnicalDesign y DAG ya vinculados mediante lectura SQLite y barreras Git compartidas. Marcan secciones
  ausentes y publica una revisión SHA-256. La aprobación WS exige privilegio del
  operador, rechaza marcadores gestionados y reutiliza `commands/feature.ts`.
  El servicio valida de nuevo la revisión bajo transacción, serializa reenvíos y
  guarda `approved_plan_revision` atómicamente con la aprobación y registra un par
  `pending`/`approved` por nueva vinculación. CLI calcula la revisión con la misma
  proyección. Lectura y listado exigen conexión privilegiada antes de acceder al
  Project vinculado. VS Code rechaza la ruta. Un fallo de confirmación tras commit
  emite un aviso sin contenido y queda como riesgo residual aceptado sin recuperación.

- `featureIdeas.ts` (SA-109): borradores locales `.softwareagents/ideas/<Project>/FEAT-NNN.md`,
  ids reservados con creación exclusiva y colisiones con Features/Brain/ideas.
  `requestIdeas`/`submitIdea` usan el WS privilegiado existente; solo id/hash en
  auditoría, sin lanzar ni aprobar. El request queda listo para el validador CLI.
  [Contrato y límites](../feature-pipeline.md#ideas-desde-la-oficina-sa-109).

- `ideaDocument.ts`, `commands/featureIdea.ts` (SA-142): extracción local compartida
  de PDF/MD/TXT con `unpdf` (PDF.js serverless, JavaScript puro). Hasta 5 MiB de
  archivo y texto extraído; el borrador con entrevista conserva su límite de 1 MiB.
  `extractIdeaDocument` devuelve una vista previa correlacionada por el WS
  privilegiado, sin persistir. Nueva idea permite editar antes del guardado.
  `feature idea --from <archivo> [--confirm]` autentica al operador y ofrece revisión,
  edición multilínea, entrevista y confirmación interactiva. Ambos rechazan procesos
  gestionados. El contenido se conserva como datos literales y Requirements lo
  incorpora al bloque JSON no confiable del compilador.

- `commands/feature.ts`, `requirements.ts` (SA-041): petición → FeatureSpec
  validado con Given/When/Then y EARS, vía worker `brain_write`; aprobación humana
  vinculada al SHA y Human Decisions. [Feature pipeline](../feature-pipeline.md).

- `commands/task.ts` (SA-027): `task import/list/backup`, validación SA-014,
  importación atómica e inmutable por key, snapshots SQLite con WAL y auditoría.
  Restore offline y pruebas en [task-cli.md](../task-cli.md).

- `modelCascade.ts` (SA-103): cascada opt-in del Operator, verificadores compartidos con evals, reinicio entre intentos y auditoría/telemetría por intento; [executor-selection.md](../executor-selection.md#cascada-con-verificador-sa-103-opt-in).

- `evalCommand.ts`, `evalTasks.ts`, `evalCriteria.ts`, `evalWorktree.ts`, `evalReport.ts`
  (SA-094): banco histórico estricto, `eval list/validate/run/report`, ejecución
  explícita sobre la ruta del worker y JSONL de métricas en Git common dir.
  Guardas CI/autopilot en `evalGuard.ts`; comparación de AgentSpecs, coste y Pareto.
  Véase [evals.md](../evals.md).

- `telemetry.ts`, `telemetryObservations.ts`, `telemetryCommand.ts` (SA-095): spans
  GenAI por Execution/herramienta, JSONL acotado en Git common dir y OTLP opcional
  exclusivo del Operator, sin contenido. `pixel-agents telemetry summary --json`
  resume tokens, caché, fases y precios declarados sin lanzar. Véase
  [execution-telemetry.md](../execution-telemetry.md).

- `boardWatcher.ts`: lectura del espejo `docs/backlog/board.json`, claims y
  progreso SQLite del Git common dir; publica `BoardState` con tareas, propiedad,
  eventos, cuotas, decisiones y reuniones. Las fuentes ausentes quedan explícitas;
  no inventa estado ni escribe en ellas.
- `codexWatcher.ts`: descubre y sigue rollouts de `~/.codex/sessions` del workspace,
  traduce actividad y contexto al protocolo compartido y etiqueta los Characters
  como Codex. Funciona junto al runtime Claude; redescubre las Sessions sin
  persistirlas mediante el parser Claude.
- `companyControl.ts`: controla autopilot y respuestas a Human Decisions para
  clientes privilegiados. Solo ejecuta argv autorizado por Operator config;
  `board.json` no concede autoridad. Las rutas de estado y decisiones pasan por
  `pathGuard.ts` (`resolveInside`, con realpath para contener enlaces).
- `quotaReader.ts`: obtiene cuotas observadas de logs Claude y rollouts Codex,
  incluida la ventana semanal; distingue datos desconocidos y ventanas renovadas.
  Es una lectura observacional, no una reserva de capacidad.
- `modelTiers.ts`, `modelPolicy.ts`, `modelTierAdmission.ts`, `taskModelInputs.ts`:
  niveles economy/standard/deep, pesos declarativos, catálogo y tope exclusivos
  del operador, selección bajo admisión SA-036; `quotaCommand.ts` explica sin
  lanzar. Config inválida: rechazo aislado por Project y diagnóstico conservado;
  worker/quota fallan cerrados, oficina/settings siguen funcionando. La lectura no
  lanza sondas; soporte Claude se cachea por binario y se comprueba solo para
  candidatos alcanzables y permitidos. El fallback
  declarativo reemplaza tipo/tamaño ausentes (implementation/M por defecto).
  Todos los workers admiten bajo orden Claude → Codex; maxExecutions limita los
  slots totales (ausente sin tope, 0 espera). `worker.ts` comprueba identidad Git
  antes de reservar y registra el intento antes de preparar/lanzar, con Session
  y PID nulos; actualiza session_id cuando se conoce. Si falta la Task, crea
  DRAFT/unknown y usa fallback. Al iniciar un publicador se recogen publicaciones
  muertas y sus tombstones tras 24 h; vivos/dudosos se conservan.
  Registra selección en WorkStore/audit y registry →
  `agentRoles.ts` → overlay. Véase [executor-selection.md](../executor-selection.md).
- `domainEventRelay.ts`: snapshot de trabajo al conectar y avisos en vivo desde
  `domain_events` del WorkStore (solo lectura, cursor en memoria; SA-029).
- `agentRoles.ts`: extrae etiquetas de rol y departamento de metadatos y briefs
  explícitos de Sessions, sin adivinarlas por actividad ni almacenar o mostrar
  prompts. Estas etiquetas visuales no son AgentSpecs ni permisos.

- `reviewPasses.ts` y `workerReview.ts` (SA-155) usan `DagTask.size` para un pase
  en S y dos independientes en M/L. Validación y downgrades preceden a la síntesis
  por archivo, línea y categoría, conservando la mayor severidad y cada original
  en `passes`. La segunda Execution reutiliza admisión, cuota, slots y catálogo.
  Reserva el coste del primer pase dentro del 20 % del coste base observado de la
  tarea, descontando pases adicionales anteriores y respetando budgets. Costes
  desconocidos o admisión insuficiente quedan como fallback en `runtimeNotes`.
  Claude recibe `--max-budget-usd` y el runtime cancela al alcanzar el límite
  observado. La respuesta en curso puede excederlo, limitación del Executor actual.
- `projectQualityLint.ts` (SA-155) añade lint a los scripts cambiados del Developer.
  `prepareProject` crea manifiesto y Brain. El pase adicional usa configuración
  aislada y conserva el ESLint del proyecto. No-double-cast y no-explicit-any son
  errores, assertion-safety y max-lines (1000) son avisos. Se distribuyen los assets
  `eslint-rules/` junto al CLI y ESLint/typescript-eslint como dependencias de runtime.

### Paneles (`webview-ui/src/components/`)

- `ProjectSummaryPanel.tsx` (SA-156) incluye «Stack del proyecto» dentro de Proyecto.
  Presenta la opción humana, componentes, motivo, riesgos y compatibilidad hexagonal
  con StatusChip «Aceptado». La proyección valida el SHA y mantiene el texto literal
  y saneado. El campo opcional `ProjectSummary.stack` conserva compatibilidad con
  snapshots anteriores y la sección permite consultar el stack en solo lectura.

- `NewProjectDialog.tsx` y `office/newProjectWizard.ts` (SA-157) abren «Nuevo
  proyecto» desde Ajustes. `newProject.ts` comprueba ingreso humano y privilegio
  antes de leer configuración o disco, propone nombres por palabras del contexto
  y explora solo directorios locales sin enlaces. Guarda la carpeta predeterminada
  en la configuración existente del adaptador. Valida escritura, espacio libre y
  conflictos, reutiliza `prepareProject` y el rebind de la oficina. VS Code abre la
  carpeta resultante. El resultado conserva el alojamiento elegido, con GitHub
  privado pendiente del siguiente paso (SA-146).

- `ProjectSummaryPanel.tsx` (SA-145) abre «Proyecto» desde la barra y la ventana
  de la oficina. `projectSummary.ts` compone una única proyección de solo lectura
  con el manifiesto, Features/WorkStore, planes vinculados, ideas y auditoría.
  Muestra objetivos, progreso por funcionalidad, hitos, trabajo terminado,
  decisiones, riesgos, bloqueos y siguientes tareas con dependencias satisfechas.
  El consumo usa contadores y costes persistidos del ledger, con cobertura
  explícita y valores desconocidos. Si falta el ledger, muestra la telemetría
  conservada, sin sumar fuentes ni recalcular precios. Los artefactos ilegibles se
  señalan. El panel permite actualizar y abrir los paneles existentes.
  SA-148 añade el flujo desplegable de ocho etapas dentro de «Proyecto». `projectWorkflow.ts`
  aplica una política única a Features, tareas, aprobaciones, ideas y decisiones
  de las mismas lecturas del resumen. Cada nodo muestra estado con icono y texto,
  contadores y Sessions registradas en ejecuciones activas. Conserva las etapas
  terminadas cuando hay evidencia en los estados y transiciones canónicos.
  Abre «Trabajo» con las
  claves de tareas de esa etapa y conserva su agrupación existente. Los eventos
  del Project refrescan el snapshot correlacionado, con reconciliación periódica
  para cambios de artefactos. El diagrama se adapta al ancho de la ventana y usa
  indicadores estáticos, también con movimiento reducido.

- `FeaturePlanDialog.tsx` y `office/featurePlanController.ts` (SA-111) abren «Ver
  plan» desde FeaturesPanel. Siete secciones de texto literal y aprobación con
  revisión explícita. Sin privilegio muestran el mensaje de solo lectura. Doble clic bloqueado,
  desconexión/timeout invalidan la capacidad y una revisión obsoleta provoca una
  lectura nueva. Una FeatureSpec aprobada con revisión distinta o nula muestra
  «FeatureSpec aprobada; este plan ha cambiado y no está aprobado» y permite aprobar
  la revisión actual. El gate de Developer sigue dependiendo solo del estado de
  Feature. No editan ni lanzan etapas.

Consumen la proyección compartida de `webview-ui/src/office/boardStore.ts`.
Las acciones se envían por Transport y el runtime valida su autoridad.

- `NewIdeaDialog.tsx`, `IdeasList.tsx` y `office/ideasStore.ts` (SA-109): «Nueva
  idea» en la barra, guardado confirmado y comando de continuación; IdeasList
  separa los pendientes de las Features reales dentro de FeaturesPanel. Errores
  de Project/privilegio visibles y ningún reenvío automático. VS Code explica la
  deshabilitación hasta disponer de selección de Project para este control.

- `CompanyHud.tsx`: resumen de actividad, cuotas observadas y control de autopilot.
- `BacklogPanel.tsx`: tareas por fase, prioridad, propiedad y eventos recientes,
  con acceso a las Sessions asociadas.
- `DecisionsPanel.tsx`: preguntas, recomendaciones y opciones para Human Decisions;
  envía la respuesta elegida para que el manager la aplique.
- `MeetingPanel.tsx`: reunión reciente, rondas, intervenciones, espera de cuota y
  decisión o escalado al propietario.
- `ExecutorPanel.tsx` (SA-091): «Executors para nuevas tareas» en el HUD, también sin
  board. Estado en `office/executorStore.ts`, vista pura en `office/executorPanelView.ts`.
  El switch es la elección del operador y solo cambia con el resultado confirmado
  (sin actualización optimista; «Guardando…», timeout → resync); sin privilegio es de
  solo lectura. Desconocido nunca se pinta como disponible. El overlay muestra la razón
  registrada de la asignación (`assignmentReason`) o «Sesión externa · asignación no
  gestionada»; nunca la infiere. SA-092: casillas por nivel (`catalogLevels`) para el
  operador, con el mismo flujo pendiente/resync; tachado = nivel no permitido.

### AgentSpec v1alpha1 permission profiles

`core/schemas/agent-spec.schema.json` and `core/src/agentSpec.ts` define the minimal
role declaration. All sections are required; lists may be empty. Model IDs,
`model`, `models`, `autonomyLevel` and unknown fields are rejected. `capabilityClass`
describes a capability (for example `high_reasoning`), not a specific model.
Autonomy remains in Operator config.

- `read_only`: read project context; no project file edits.
- `brain_write`: also propose edits to the Git-versioned Project Brain.
- `branch_write`: also edit code in the assigned task branch/worktree.

Each role declares one requested permission ceiling. These profiles grant no
merge, deployment, Operator config writes or unrestricted tools. External policy
must authorize and enforce access; declaring a profile does not confine an Executor.
`context.brainPaths` is declarative: consumers must validate path containment before
reading. The canonical domain vocabulary remains in `CONTEXT.md`.

## ClickUp mirror (SA-053)

ClickUp reflects the work store; it is never the source of truth. `server/src/integrations/clickup/`:
`client.ts` (REST: list tasks, set status, read/post comments; honours `X-RateLimit-Remaining/Reset`,
retries a 429 after the reset; errors carry only the HTTP status and route), `mirror.ts`
(reconciliation: binds by ClickUp custom id, then by a task name that starts with the work-store key;
any drift — a hand-made change included — is audited as `drift` and overwritten, the work store wins;
the PR comment text is its own idempotency key) and `sync.ts` (one run for the bound Project, plus the
office timer every `CLICKUP_SYNC_INTERVAL_MS`).

Opt-in per Project in the Operator config (`~/.pixel-agents/config.json`, never the repository):

```json
"clickupMirror": {
  "enabled": true,
  "statuses": { "READY": "to do", "IN_PROGRESS": "in progress", "REVIEW": "review",
                "QA": "qa", "BLOCKED": "blocked", "DONE": "complete" }
}
```

The lists come from `clickup.listIds` in `project.yaml`. The token comes from `CLICKUP_TOKEN` or
`~/.pixel-agents/secrets.json` (`{"clickupToken": "…"}`, owner-only permissions); it never reaches
the repository, logs or audit. Every write passes `clickup_write` (A3 for system actors);
a denial writes nothing and is audited. `pixel-agents clickup sync [--dry-run]` runs one
reconciliation by hand. Cancelled tasks have no column and are left alone. Webhooks and OAuth
remain out of scope.

**Devex callouts:** new optional env var `CLICKUP_TOKEN`; new optional secret file
`~/.pixel-agents/secrets.json` (the owner-only check is skipped on Windows, where POSIX modes do not
apply); once a Project opts in, the office makes outbound HTTPS calls to `api.clickup.com` every
five minutes. A plain `clickup sync` run is the `system` actor, so it needs autonomy A3; from a
managed Session it is the `agent` actor.

## Docker sandbox (SA-058)

`sandboxConfig`, `sandboxCommand` y `executors/dockerSandbox`, `sandboxLifecycle`,
`sandboxPaths` añaden aislamiento Docker opcional por proyecto, perfiles dedicados
y limpieza durante cancelación/recuperación. El spawn sigue pasando por
`registeredProcess` y su Job de Windows. Véase [setup y límites](../security/docker-sandbox.md).
