import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { BoardItem, BoardState } from '../../../core/src/messages.js';
import {
  TASK_CHANGE_MAX_CHARS,
  TASK_CHANGE_TEXT,
  taskChangeImpact,
  taskChangePolicy,
} from '../../../core/src/taskChangePolicy.js';
import { MARKET_ROLE } from '../constants.js';
import { es } from '../i18n/es.js';
import { useOfficeAccess } from '../office/accessStore.js';
import { type CharacterLook, roleLook, taskLook } from '../office/characterLook.js';
import { decisionOptions } from '../office/decisionOptions.js';
import { knownText } from '../office/displayText.js';
import { dateText, newerProposal } from '../office/opportunityPresentation.js';
import { readableStateText, taskStateExplanation } from '../office/statusPresentation.js';
import { TaskDetailController } from '../office/taskDetailController.js';
import { taskPrDescription, taskTitle } from '../office/taskDetailPresentation.js';
import { isBrowserRuntime } from '../runtime.js';
import { transport } from '../transport/index.js';
import { DockIcon } from './DockIcon.js';
import { OpportunityAnswer } from './OpportunityAnswer.js';
import { OpportunityView } from './OpportunityView.js';
import { Portrait } from './Portrait.js';
import { StatusChip } from './StatusChip.js';
import { Button } from './ui/Button.js';

export function TaskDetail({
  item,
  board,
  characters,
  onBack,
  onSelectTask,
}: {
  item: BoardItem;
  board: BoardState;
  characters: ReadonlyMap<number, CharacterLook>;
  onBack: () => void;
  onSelectTask: (key: string) => void;
}) {
  const [controller] = useState(
    () => new TaskDetailController(transport, board.projectId ?? '', item.id),
  );
  const view = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const access = useOfficeAccess();
  const [mode, setMode] = useState<'detail' | 'edit' | 'confirm'>('detail');
  const [text, setText] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const reply = useRef<HTMLDivElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => controller.start(), [controller]);
  useEffect(() => {
    if (!view.detail) setMode('detail');
  }, [view.detail]);
  const detail = view.detail;
  const task = detail?.item ?? item;
  const kind = taskChangePolicy(task.phase);
  const operator = isBrowserRuntime && access?.privileged === true && access.reason === null;
  const writable = operator && detail?.canChange === true;
  const decisions =
    detail?.decisions ??
    board.decisions.filter(
      (decision) =>
        decision.status !== 'answered' &&
        (decision.blocks?.includes(item.id) ||
          (!!item.epic && decision.blocks?.includes(item.epic))),
    );
  const newer = detail?.opportunity && newerProposal(item.id, board.items);
  const impact = detail?.impact ?? taskChangeImpact(item, board.items);
  const description = readableStateText(detail?.description ?? item.note);
  const explanation = taskStateExplanation(task.phase);
  const feature = knownText(detail?.featureTitle) ?? knownText(task.epic);
  const dependencies = task.dependsOn?.map(
    (key) => board.items.find((candidate) => candidate.id === key) ?? { id: key, title: key },
  );
  const look = detail?.opportunity ? roleLook(MARKET_ROLE) : taskLook(task, characters);
  return (
    <section className="task-detail" data-testid="task-detail" aria-label="Detalle de tarea">
      <div className="task-toolbar">
        <Button variant="ghost" className="task-back" onClick={onBack}>
          <DockIcon name="back" />
          {es.navigation.backToWork}
        </Button>
        <Button
          variant="ghost"
          onClick={controller.refresh}
          disabled={view.pending || view.loading}
        >
          Actualizar
        </Button>
        {detail?.opportunity?.canAnswer && (
          <Button onClick={() => reply.current?.focus()}>{es.opportunity.answer.go}</Button>
        )}
      </div>
      <header className="task-header">
        {look && <Portrait look={look} large />}
        <div className="task-header-text">
          <h3 tabIndex={-1} ref={heading}>
            {detail?.opportunity ? es.opportunity.label : taskTitle(task)}
          </h3>
          {feature && <p className="text-text-muted">Funcionalidad {feature}</p>}
          {detail?.opportunity && (
            <p className="text-text-muted">
              {es.opportunity.made(
                item.id,
                dateText(detail.opportunity.createdAt),
                dateText(detail.opportunity.validUntil),
              )}
            </p>
          )}
        </div>
        <StatusChip state={task.phase} />
      </header>
      {detail?.origin && (
        <div>
          <p>Seguimiento de {taskTitle(detail.origin)}</p>
          <Button onClick={() => onSelectTask(detail.origin!.id)}>Ver tarea original</Button>
        </div>
      )}
      {detail?.opportunity ? (
        <>
          {newer && (
            <div className="flex flex-wrap items-center gap-8">
              <p>{es.opportunity.newer}</p>
              <Button onClick={() => onSelectTask(newer.id)}>{es.opportunity.openNewer}</Button>
            </div>
          )}
          <OpportunityView proposal={detail.opportunity}>
            <div className="opportunity-reply" tabIndex={-1} ref={reply}>
              <OpportunityAnswer
                proposal={detail.opportunity}
                writable={writable}
                pending={view.pending}
                onAnswer={controller.answer}
              />
            </div>
          </OpportunityView>
        </>
      ) : (
        <>
          {explanation && <p>{explanation}</p>}
          {description ? (
            <p className="whitespace-pre-wrap">{description}</p>
          ) : (
            <p>
              Esta tarea aún no tiene una descripción registrada. Puedes consultar su estado y sus
              decisiones pendientes.
            </p>
          )}
        </>
      )}
      {(!detail?.opportunity || decisions.length > 0) && (
        <section aria-label="Decisiones pendientes">
          <h4>Decisiones pendientes</h4>
          {decisions.length === 0 && <p>No hay decisiones pendientes para esta tarea.</p>}
          {decisions.map((decision) => (
            <div key={decision.id} className="panel-card">
              <p className="whitespace-pre-wrap">{readableStateText(decision.question)}</p>
              <ul>
                {decisionOptions(decision).map((option) => (
                  <li key={option.id}>
                    <strong>{readableStateText(option.label)}</strong>
                    {option.details && (
                      <p>
                        {[option.details.benefit, option.details.cost, option.details.risk]
                          .map(readableStateText)
                          .filter(Boolean)
                          .join(' ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {!detail?.opportunity && (
        <>
          <section aria-label="Dependencias">
            <h4>Dependencias</h4>
            {dependencies?.length ? (
              <ul>
                {dependencies.map((dependency) => (
                  <li key={dependency.id}>{taskTitle(dependency)}</li>
                ))}
              </ul>
            ) : (
              <p>Esta tarea puede avanzar sin esperar a otras tareas.</p>
            )}
          </section>
          <section aria-label={es.pullRequest.title}>
            <h4>{es.pullRequest.title}</h4>
            <p>{taskPrDescription(task)}</p>
            {task.prStatus?.failedChecks.map((check) => (
              <p key={check}>{readableStateText(check)}</p>
            ))}
          </section>
        </>
      )}
      {view.loading && <p role="status">Leyendo la tarea y su impacto…</p>}
      {view.notice && <p role="status">{view.notice}</p>}
      {/* A proposal has its own answers. */}
      {kind && !detail?.opportunity && (
        <section aria-label="Pedir un cambio" className="flex flex-col gap-6">
          <h4>Pedir un cambio</h4>
          <p>{TASK_CHANGE_TEXT[kind]}</p>
          {/* The status notice above already explains a denied connection; say it once. */}
          {!writable && !view.notice && (
            <p>
              Solo lectura. Puedes consultar lo que haría esta acción. Para confirmar necesitas una
              oficina abierta por ti con acceso de operador.
            </p>
          )}
          {/* Without operator access the step can never happen: the text says so, no dead button. */}
          {mode === 'detail' && operator && (
            <Button
              disabled={!writable || view.pending}
              onClick={() => {
                setText(kind === 'revise_spec' ? (detail?.description ?? '') : '');
                setMode('edit');
              }}
            >
              Pedir un cambio
            </Button>
          )}
          {mode !== 'detail' && (
            <>
              <label className="flex flex-col gap-4">
                {kind === 'revise_spec' ? 'Especificación editada' : 'Qué quieres cambiar'}
                <textarea
                  rows={6}
                  maxLength={TASK_CHANGE_MAX_CHARS}
                  value={text}
                  disabled={mode === 'confirm' || view.pending}
                  onChange={(event) => setText(event.target.value)}
                />
              </label>
              {mode === 'edit' ? (
                <Button disabled={!text.trim() || !writable} onClick={() => setMode('confirm')}>
                  Revisar impacto
                </Button>
              ) : (
                <>
                  <h4>Tareas que podrían verse afectadas</h4>
                  <p>Incluye las tareas dependientes y las de la misma funcionalidad.</p>
                  {impact.length ? (
                    <ul data-testid="task-change-impact">
                      {impact.map((affected) => (
                        <li key={affected.id}>
                          {taskTitle(affected)} <StatusChip state={affected.phase} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No hay otras tareas afectadas registradas.</p>
                  )}
                  <p>{TASK_CHANGE_TEXT[kind]}</p>
                  <Button
                    variant="primary"
                    disabled={!writable || view.pending}
                    onClick={() => controller.confirm(text)}
                  >
                    {view.pending ? 'Guardando…' : 'Confirmar cambio'}
                  </Button>
                  <Button disabled={view.pending} onClick={() => setMode('edit')}>
                    Volver a editar
                  </Button>
                </>
              )}
              <Button disabled={view.pending} onClick={() => setMode('detail')}>
                Cancelar
              </Button>
            </>
          )}
        </section>
      )}
    </section>
  );
}
