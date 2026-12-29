import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { DECISION_REVIEW_ARM_MS } from '../constants.js';
import { getBoardState, subscribeBoard, useBoard } from '../office/boardStore.js';
import { decisionOptions } from '../office/decisionOptions.js';
import type { DecisionReview } from '../office/decisionReview.js';
import { reconcileDecisionReview, reviewDecision } from '../office/decisionReview.js';
import { transport } from '../transport/index.js';
import { Consequences, DecisionCard, PastDecisions } from './DecisionCard.js';
import { Button } from './ui/Button.js';

interface DecisionsPanelProps {
  hosted?: boolean;
  isOpen: boolean;
  onClose: () => void;
}

const subscribeTransport = (listener: () => void) => transport.onStateChange(listener);
const transportState = () => transport.state;

/** Only an explicit human confirmation sends the original option ID. */
export function DecisionsPanel({ isOpen, onClose, hosted = false }: DecisionsPanelProps) {
  const board = useBoard();
  const connection = useSyncExternalStore(subscribeTransport, transportState, transportState);
  const [review, setReview] = useState<DecisionReview>({ phase: 'choosing' });
  const reviewRef = useRef<DecisionReview>(review);
  // Opening the review shifts the layout: the second click of a double click must hit nothing.
  const [armed, setArmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const updateReview = (next: DecisionReview) => {
    reviewRef.current = next;
    setReview(next);
  };
  useEffect(
    () =>
      subscribeBoard(() => {
        const next = reconcileDecisionReview(reviewRef.current, getBoardState());
        reviewRef.current = next;
        setReview(next);
      }),
    [],
  );
  useEffect(() => {
    return transport.onStateChange(() => {
      if (transport.state !== 'connected' && reviewRef.current.phase === 'sent') {
        reviewRef.current = { phase: 'choosing' };
        setReview(reviewRef.current);
      } else if (transport.state !== 'connected' && reviewRef.current.phase === 'reviewing') {
        reviewRef.current = { phase: 'invalid' };
        setReview(reviewRef.current);
      }
    });
  }, []);
  useEffect(
    () =>
      transport.onMessage((message) => {
        // Notices have no decision correlation or success/rejection discriminator.
        // Release only the local send lock; the board remains the authority.
        if (message.type === 'companyNotice' && reviewRef.current.phase === 'sent') {
          reviewRef.current = { phase: 'choosing' };
          setReview(reviewRef.current);
        }
      }),
    [],
  );
  useEffect(() => {
    setArmed(false);
    if (review.phase !== 'reviewing') return;
    const timer = setTimeout(() => setArmed(true), DECISION_REVIEW_ARM_MS);
    return () => clearTimeout(timer);
  }, [review.phase]);
  useEffect(() => {
    if (!isOpen) {
      reviewRef.current = { phase: 'choosing' };
      setReview(reviewRef.current);
    }
  }, [isOpen]);
  useEffect(() => {
    if (review.phase !== 'choosing') heading.current?.focus();
    else returnFocus.current?.focus();
  }, [review.phase]);
  if (!isOpen) return null;
  const currentReview = reconcileDecisionReview(review, board);
  const decisions = board?.decisions ?? [];
  const open = decisions.filter((d) => d.status === 'open');
  const change = () => {
    updateReview({ phase: 'choosing' });
  };
  const confirm = () => {
    if (transport.state !== 'connected') {
      updateReview({ phase: 'invalid' });
      return;
    }
    const current = reconcileDecisionReview(reviewRef.current, getBoardState());
    if (current.phase !== 'reviewing') {
      updateReview(current);
      return;
    }
    updateReview({ phase: 'sent', decisionId: current.decision.id });
    transport.send({ type: 'companyDecision', id: current.decision.id, answer: current.answer });
  };
  return (
    <div
      className="read-only-panel decisions-panel"
      data-testid="decisions-panel"
      role="region"
      aria-label="Decisiones"
    >
      {!hosted && (
        <div className="flex items-center gap-8">
          <h2 className="flex-1">Decisiones del propietario</h2>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      )}
      <p>
        Aquí aparecen las preguntas que los agentes no pueden decidir solos. Tú eliges; ellos
        continúan.
      </p>
      {currentReview.phase !== 'choosing' && (
        <section className="decision-review" aria-label="Revisar respuesta">
          <h3 ref={heading} tabIndex={-1}>
            Revisar respuesta
          </h3>
          {currentReview.phase === 'reviewing' ? (
            <>
              <p>{currentReview.decision.question}</p>
              <p>
                Vas a responder:{' '}
                <strong>
                  {
                    decisionOptions(currentReview.decision).find(
                      (option) => option.id === currentReview.answer,
                    )?.label
                  }
                </strong>
              </p>
              <Consequences
                details={currentReview.decision.structuredOptions?.find(
                  (option) => option.id === currentReview.answer,
                )}
              />
              <div className="flex gap-8 flex-wrap">
                <Button variant="primary" disabled={!armed} onClick={confirm}>
                  Confirmar
                </Button>
                <Button disabled={!armed} onClick={change}>
                  Cambiar
                </Button>
              </div>
            </>
          ) : (
            <>
              <p role="status">
                {currentReview.phase === 'invalid'
                  ? 'La decisión ha cambiado, ya no está disponible o la ha resuelto otra persona. No se ha enviado tu respuesta. Revisa las opciones actuales.'
                  : 'Respuesta enviada. No consta que se haya aplicado. Esperando la actualización de la decisión.'}
              </p>
              <Button onClick={change}>Volver a las decisiones</Button>
            </>
          )}
        </section>
      )}
      {board && open.length === 0 && <p>No hay decisiones pendientes.</p>}
      {board &&
        open.map((d) => (
          <DecisionCard
            key={d.id}
            decision={d}
            items={board.items}
            disabled={currentReview.phase !== 'choosing' || connection !== 'connected'}
            onChoose={(answer, button) => {
              if (reviewRef.current.phase !== 'choosing') return;
              returnFocus.current = button;
              updateReview(reviewDecision(board, d, answer));
            }}
          />
        ))}
      <PastDecisions
        decisions={decisions.filter((d) => d.status !== 'open')}
        items={board?.items ?? []}
      />
    </div>
  );
}
