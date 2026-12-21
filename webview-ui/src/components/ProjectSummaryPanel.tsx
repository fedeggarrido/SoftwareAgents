import type {
  ProjectSummary,
  ProjectSummaryItem,
  WorkflowStageId,
} from '../../../core/src/messages.js';
import { PROJECT_EMPTY_TEXT } from '../constants.js';
import { es } from '../i18n/es.js';
import { featureCostLabel, featuresReasonText } from '../office/featuresStore.js';
import type { PanelTab } from '../office/panelWindowState.js';
import { useProjectSummary } from '../office/useProjectSummary.js';
import { DockIcon } from './DockIcon.js';
import { GithubHostingWizard } from './GithubHostingWizard.js';
import { OperatorOnlyNotice } from './OfficeRecoveryActions.js';
import { ProjectWorkflow } from './ProjectWorkflow.js';
import { StatusChip } from './StatusChip.js';
import { Button } from './ui/Button.js';
import { PanelHeading } from './ui/PanelHeading.js';

const DETAILS: ReadonlyArray<{ tab: PanelTab; label: string }> = [
  { tab: 'features', label: 'Ver funcionalidades' },
  { tab: 'backlog', label: es.navigation.openWork },
  { tab: 'decisions', label: 'Ver decisiones' },
];

function SummaryList({
  title,
  items,
  empty,
}: {
  title: string;
  items: ProjectSummaryItem[];
  empty: string;
}) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <span>{item.text}</span>
              {item.at && (
                <time dateTime={item.at}>
                  Actividad del {new Date(item.at).toLocaleDateString('es-ES')}
                </time>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-muted">{empty}</p>
      )}
    </section>
  );
}

/** Render the server projection literally. No work-state computation belongs here. */
export function ProjectSummaryContent({ summary }: { summary: ProjectSummary }) {
  const cost = summary.cost;
  return (
    <div className="project-summary-content">
      <h2>{summary.name}</h2>
      <SummaryList
        title="Qué estamos construyendo"
        items={summary.goals}
        empty="El objetivo aparecerá aquí cuando esté disponible en una idea o especificación."
      />
      {!!summary.notices.length && (
        <div role="status">
          {summary.notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      )}
      <SummaryList
        title="Decisiones que te esperan"
        items={summary.decisions}
        empty="Sin decisiones pendientes registradas."
      />
      <section aria-label={es.vocabulary.stack}>
        <h3>{es.vocabulary.stack}</h3>
        {summary.stack?.length ? (
          summary.stack.map((stack) => (
            <div key={stack.feature}>
              <h4>
                {stack.name} · {stack.feature}
              </h4>
              <StatusChip state="stack_accepted" />
              <p>{stack.why}</p>
              <dl>
                {stack.components.map((component) => (
                  <div key={component.label}>
                    <dt>{component.label}</dt>
                    <dd>{component.value}</dd>
                  </div>
                ))}
              </dl>
              <p>{stack.compatibility}</p>
              <p>Riesgos · {stack.risks}</p>
            </div>
          ))
        ) : (
          <p>{es.vocabulary.stackPending}</p>
        )}
      </section>
      <section aria-label="Progreso por funcionalidad">
        <h3>Progreso por funcionalidad</h3>
        {summary.features.length ? (
          <ul className="project-summary-features">
            {summary.features.map((feature) => (
              <li key={feature.key}>
                <div>
                  <strong>{feature.title ?? feature.key}</strong>{' '}
                  <span className="text-text-muted">{feature.key}</span>{' '}
                  <StatusChip state={feature.state} />
                </div>
                <p>
                  {feature.done} {feature.done === 1 ? 'hecha' : 'hechas'} · {feature.inProgress} en
                  curso · {feature.pending} {feature.pending === 1 ? 'pendiente' : 'pendientes'}
                </p>
                {feature.cancelled > 0 && (
                  <p>
                    {feature.cancelled}{' '}
                    {feature.cancelled === 1 ? 'tarea cancelada' : 'tareas canceladas'}
                  </p>
                )}
                {feature.total === 0 && (
                  <p className="text-text-muted">Sin tareas de implementación registradas.</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Las funcionalidades y su progreso aparecerán aquí al preparar los requisitos y las
            tareas de una Nueva idea.
          </p>
        )}
      </section>
      <SummaryList
        title="Hitos alcanzados"
        items={summary.milestones}
        empty="Todavía no hay hitos registrados."
      />
      <SummaryList
        title="Últimas entregas y trabajo terminado"
        items={summary.deliveries}
        empty="Todavía no hay entregas registradas."
      />
      <SummaryList
        title="Riesgos registrados"
        items={summary.risks}
        empty="Sin riesgos registrados en las ideas y especificaciones disponibles."
      />
      <SummaryList title="Bloqueos" items={summary.blockers} empty="Sin bloqueos registrados." />
      <section aria-label="Coste y consumo">
        <h3>Coste y consumo</h3>
        {cost.executions === 0 ? (
          <p>Sin datos de coste o consumo registrados.</p>
        ) : (
          <>
            <p>Coste registrado · {featureCostLabel(cost)}</p>
            <p>
              Cobertura del coste · {cost.costKnown} de {cost.executions} ejecuciones registradas
            </p>
            <p>Tokens de entrada · {cost.inputTokens?.toLocaleString('es-ES') ?? 'sin datos'}</p>
            <p>Tokens de salida · {cost.outputTokens?.toLocaleString('es-ES') ?? 'sin datos'}</p>
            {cost.tokenKnown !== null && (
              <p>
                Cobertura de entrada · {cost.tokenKnown} de {cost.executions} ejecuciones
                registradas
              </p>
            )}
            {cost.source === 'retained_telemetry' && (
              <p>Consumo limitado al historial de telemetría conservado.</p>
            )}
            {cost.source === 'ledger' && (
              <p className="text-text-muted">
                El coste conserva la estimación API registrada en cada ejecución.
              </p>
            )}
          </>
        )}
      </section>
      <SummaryList
        title="Próximos pasos"
        items={summary.nextSteps}
        empty="Crea una Nueva idea desde la barra de la oficina para definir qué construir."
      />
    </div>
  );
}

export function ProjectSummaryPanel({
  isOpen,
  onClose,
  onNavigate,
  onWorkflowStage,
  hosted = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: PanelTab) => void;
  onWorkflowStage: (id: WorkflowStageId) => void;
  hosted?: boolean;
}) {
  const { projectId, connection, store, snapshot, refresh } = useProjectSummary(isOpen);
  if (!isOpen) return null;
  return (
    <section
      role="region"
      aria-label="Resumen del proyecto"
      data-testid="project-summary-panel"
      className="read-only-panel project-summary"
    >
      <PanelHeading hosted={hosted} title="Proyecto" onClose={onClose}>
        <Button
          size="sm"
          variant="ghost"
          disabled={!projectId || connection !== 'connected' || store.phase === 'loading'}
          onClick={refresh}
        >
          Actualizar
        </Button>
      </PanelHeading>
      {snapshot?.summary && (
        <ProjectWorkflow stages={snapshot.summary.workflow} onSelect={onWorkflowStage} />
      )}
      {connection !== 'connected' ? (
        <p role="status">El resumen estará disponible al recuperar la conexión.</p>
      ) : !projectId ? (
        <>
          <p>{PROJECT_EMPTY_TEXT}</p>
          <p>
            Crea una Nueva idea desde la barra de la oficina para preparar el proyecto. Aquí
            aparecerán su objetivo, progreso, entregas y próximos pasos.
          </p>
        </>
      ) : !snapshot ? (
        <p role="status">Cargando el resumen del proyecto…</p>
      ) : snapshot.status === 'denied' ? (
        <OperatorOnlyNotice message="El resumen del proyecto solo lo ve el operador." />
      ) : snapshot.status === 'unknown_project' ? (
        <p role="alert">El proyecto seleccionado ya no está vinculado a esta oficina.</p>
      ) : snapshot.status === 'read_error' ? (
        <div role="alert">
          <p>No se pudo leer el resumen. {featuresReasonText(snapshot.reason)}</p>
          <Button onClick={refresh}>Reintentar</Button>
        </div>
      ) : snapshot.status === 'empty' && snapshot.summary ? (
        <div className="project-summary-content">
          <h2>{snapshot.summary.name}</h2>
          <p>Crea una Nueva idea desde la barra de la oficina para definir qué construir.</p>
          <p>
            Aquí aparecerán el objetivo de la app, el progreso de sus funcionalidades, las entregas,
            las decisiones, los riesgos y los próximos pasos.
          </p>
          <p>Sin datos de coste o consumo registrados.</p>
          {snapshot.summary.notices.map((notice) => (
            <p role="status" key={notice}>
              {notice}
            </p>
          ))}
        </div>
      ) : (
        snapshot.summary && <ProjectSummaryContent summary={snapshot.summary} />
      )}
      <nav aria-label="Ver detalles del proyecto" className="panel-list">
        {DETAILS.map(({ tab, label }) => (
          <button
            key={tab}
            type="button"
            className="inbox-entry panel-link"
            onClick={() => onNavigate(tab)}
          >
            <span>{label}</span>
            <DockIcon name="forward" />
          </button>
        ))}
      </nav>
      {projectId && <GithubHostingWizard key={projectId} projectId={projectId} />}
    </section>
  );
}
