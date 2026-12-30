import { Link } from 'react-router-dom';
import { toNullableNumber, toNumber } from '../../common/api/numeric';
import type {
  AnalysisDetailResponse,
  AnalysisStatus,
  DeterministicScoreResult,
  SkillMatchItem,
} from '../../common/api/types';
import {
  Button,
  ErrorBanner,
  ScoreBar,
  StatusTag,
  type StatusTone,
} from '../../common/components';
import {
  analysisAudienceLabels,
  analysisStatusLabels,
  failureReasonLabels,
  formatDateTime,
  formatScore,
} from '../../common/lib/format';
import styles from './AnalysisReportView.module.css';

const analysisStatusTones: Record<AnalysisStatus, StatusTone> = {
  Completed: 'success',
  PendingSemantic: 'warning',
  SemanticFailed: 'danger',
};

function confidenceLabel(confidence: string): string {
  const normalized = confidence.trim().toLowerCase();
  if (normalized === 'high') {
    return 'Alta';
  }
  if (normalized === 'medium') {
    return 'Media';
  }
  if (normalized === 'low') {
    return 'Baja';
  }
  return confidence;
}

function MatchGroup({
  title,
  met,
  total,
  items,
}: {
  title: string;
  met: number;
  total: number;
  items: SkillMatchItem[];
}) {
  return (
    <div className={styles.matchGroup}>
      <div className={styles.matchHeader}>
        <h3 className={styles.matchTitle}>{title}</h3>
        <span className={styles.matchCount}>
          {met}/{total}
        </span>
      </div>
      {items.length === 0 ? (
        <p className={styles.mutedText}>Sin ítems evaluados en esta categoría.</p>
      ) : (
        <ul className={styles.matchList}>
          {items.map((item) => (
            <li key={item.skill} className={styles.matchItem}>
              <span className={styles.skillName}>{item.skill}</span>
              <div className={styles.matchMeta}>
                {item.matched && item.matchedAs && item.matchedAs !== item.skill && (
                  <span>Encontrado como {item.matchedAs}</span>
                )}
                {item.matchedViaAlias && <StatusTag tone="info">Alias</StatusTag>}
                <StatusTag tone={item.matched ? 'success' : 'danger'}>
                  {item.matched ? 'Cumplido' : 'Faltante'}
                </StatusTag>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DeterministicBreakdown({
  detail,
}: {
  detail: DeterministicScoreResult;
}) {
  const mustHaveScore = toNullableNumber(detail.mustHaveScore);
  const niceToHaveScore = toNullableNumber(detail.niceToHaveScore);
  const keywordScore = toNullableNumber(detail.keywordScore);

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Desglose determinista</h2>

      <div className={styles.weights}>
        <span>Peso obligatorios: {formatScore(detail.appliedWeights.mustHaveWeight)}</span>
        <span>Peso deseables: {formatScore(detail.appliedWeights.niceToHaveWeight)}</span>
        <span>Peso palabras clave: {formatScore(detail.appliedWeights.keywordsWeight)}</span>
        <span>Extracción de claves: {detail.keywordExtractionMode}</span>
      </div>

      <div className={styles.subScores}>
        <ScoreBar
          label="Requisitos obligatorios"
          value={mustHaveScore}
          tone={detail.allMustHavesMet ? 'accent' : 'warning'}
        />
        <ScoreBar label="Requisitos deseables" value={niceToHaveScore} tone="neutral" />
        <ScoreBar label="Palabras clave" value={keywordScore} tone="neutral" />
      </div>

      <MatchGroup
        title="Requisitos obligatorios"
        met={toNumber(detail.mustHavesMet)}
        total={toNumber(detail.mustHavesTotal)}
        items={detail.mustHaveMatches}
      />
      <MatchGroup
        title="Requisitos deseables"
        met={toNumber(detail.niceToHaveMet)}
        total={toNumber(detail.niceToHaveTotal)}
        items={detail.niceToHaveMatches}
      />
      <MatchGroup
        title="Palabras clave"
        met={toNumber(detail.keywordsMet)}
        total={toNumber(detail.keywordsTotal)}
        items={detail.keywordMatches}
      />
    </section>
  );
}

export interface AnalysisReportViewProps {
  analysis: AnalysisDetailResponse;
  onRetrySemantic?: () => void;
  retrying?: boolean;
  retryError?: unknown;
  showDocumentLinks?: boolean;
}

export function AnalysisReportView({
  analysis,
  onRetrySemantic,
  retrying = false,
  retryError = null,
  showDocumentLinks = true,
}: AnalysisReportViewProps) {
  const finalScore = toNumber(analysis.finalScore);
  const deterministicScore = toNumber(analysis.deterministicScore);
  const aiScore = toNullableNumber(analysis.aiScore);
  const rawCombinedScore = toNumber(analysis.rawCombinedScore);
  const capLimit = toNullableNumber(analysis.mustHaveCapLimit);
  const inputTokens = toNullableNumber(analysis.inputTokens);
  const outputTokens = toNullableNumber(analysis.outputTokens);
  const durationMs = toNullableNumber(analysis.durationMs);

  const canRetrySemantic =
    onRetrySemantic !== undefined &&
    (analysis.status === 'PendingSemantic' || analysis.status === 'SemanticFailed');

  const failureMessage = analysis.failureReason
    ? failureReasonLabels[analysis.failureReason] ?? analysis.failureReason
    : 'La etapa semántica no se completó.';

  const semantic = analysis.semanticDetail;

  return (
    <div className={styles.report}>
      <div className={styles.statusBar}>
        <div className={styles.tags}>
          <StatusTag tone={analysisStatusTones[analysis.status]}>
            {analysisStatusLabels[analysis.status]}
          </StatusTag>
          <StatusTag tone="neutral">
            Vista {analysisAudienceLabels[analysis.audience]}
          </StatusTag>
          {analysis.cacheHit && <StatusTag tone="info">Resultado en caché</StatusTag>}
          <StatusTag tone={analysis.allMustHavesMet ? 'success' : 'warning'}>
            Obligatorios {toNumber(analysis.mustHavesMet)}/{toNumber(analysis.mustHavesTotal)}
          </StatusTag>
        </div>
        {showDocumentLinks && (
          <Link to={`/cvs/${analysis.cvDocumentId}`} className={styles.footerLink}>
            Ver CV evaluado
          </Link>
        )}
      </div>

      <div className={styles.scoreSummary}>
        <div className={styles.finalBlock}>
          <span className={styles.finalLabel}>Puntaje final</span>
          <span className={styles.finalValue}>{formatScore(finalScore)}</span>
          <span className={styles.finalMeta}>
            Combinado sin tope: {formatScore(rawCombinedScore)}
          </span>
        </div>

        <div className={styles.bars}>
          <ScoreBar
            label="Puntaje determinista"
            value={deterministicScore}
            tone="primary"
          />
          <ScoreBar
            label="Evaluación semántica (IA)"
            value={aiScore}
            tone="accent"
          />
        </div>
      </div>

      {analysis.mustHaveCapApplied && (
        <div className={styles.notice} role="status">
          <div className={styles.noticeContent}>
            <p className={styles.noticeTitle}>
              Tope por requisitos obligatorios aplicado
              {capLimit !== null ? ` (máximo ${formatScore(capLimit)})` : ''}
            </p>
            <p className={styles.noticeDetail}>
              {analysis.mustHaveCapReason ||
                'El puntaje final fue acotado porque no se cumplieron todos los requisitos obligatorios.'}
            </p>
          </div>
        </div>
      )}

      {analysis.status !== 'Completed' && (
        <div className={styles.notice} role="status">
          <div className={styles.noticeContent}>
            <p className={styles.noticeTitle}>
              {analysis.status === 'PendingSemantic'
                ? 'Evaluación semántica pendiente'
                : 'Evaluación semántica fallida'}
            </p>
            <p className={styles.noticeDetail}>
              {failureMessage} Se conserva el puntaje determinista.
            </p>
          </div>
          {canRetrySemantic && (
            <Button
              variant="secondary"
              size="sm"
              loading={retrying}
              onClick={onRetrySemantic}
            >
              Reintentar evaluación semántica
            </Button>
          )}
        </div>
      )}

      {retryError !== null && retryError !== undefined && (
        <ErrorBanner error={retryError} />
      )}

      {semantic && (
        <>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Evaluación semántica</h2>
            <div className={styles.subScores}>
              <ScoreBar
                label="Equivalencia técnica"
                value={toNullableNumber(semantic.subScores.technicalEquivalence)}
                tone="accent"
              />
              <ScoreBar
                label="Profundidad de evidencia"
                value={toNullableNumber(semantic.subScores.evidenceDepth)}
                tone="accent"
              />
              <ScoreBar
                label="Coherencia con el puesto"
                value={toNullableNumber(semantic.subScores.roleCoherence)}
                tone="accent"
              />
            </div>
          </section>

          {semantic.possibleMustHaveEquivalences.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Posibles equivalencias detectadas</h2>
              <ul className={styles.itemList}>
                {semantic.possibleMustHaveEquivalences.map((eq, index) => (
                  <li key={`${eq.missingSkill}-${index}`} className={styles.detailItem}>
                    <div className={styles.detailHeader}>
                      <span className={styles.detailTitle}>
                        {eq.missingSkill} equivalente a {eq.equivalentInCv}
                      </span>
                      <StatusTag tone="info">
                        Confianza {confidenceLabel(eq.confidence)}
                      </StatusTag>
                    </div>
                    <blockquote className={styles.quote}>{eq.evidenceQuote}</blockquote>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {analysis.audience === 'Recruiter' && semantic.executiveSummary && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Resumen ejecutivo</h2>
              <p className={styles.detailBody}>{semantic.executiveSummary}</p>
            </section>
          )}

          {analysis.audience === 'Recruiter' && semantic.interviewQuestions.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Preguntas sugeridas para entrevista</h2>
              <ul className={styles.itemList}>
                {semantic.interviewQuestions.map((item, index) => (
                  <li key={index} className={styles.detailItem}>
                    <p className={styles.detailTitle}>{item.question}</p>
                    <p className={styles.detailBody}>Foco: {item.gapOrFocus}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {analysis.audience === 'Candidate' && semantic.improvementSuggestions.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Sugerencias de mejora</h2>
              <ul className={styles.plainList}>
                {semantic.improvementSuggestions.map((suggestion, index) => (
                  <li key={index}>{suggestion}</li>
                ))}
              </ul>
            </section>
          )}

          {analysis.audience === 'Candidate' && semantic.achievementRewrites.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Reescritura sugerida de logros</h2>
              <ul className={styles.itemList}>
                {semantic.achievementRewrites.map((rewrite, index) => (
                  <li key={index} className={styles.detailItem}>
                    <p className={styles.metaLabel}>Fragmento original</p>
                    <blockquote className={styles.quote}>{rewrite.originalExcerpt}</blockquote>
                    <p className={styles.metaLabel}>Propuesta</p>
                    <p className={styles.detailTitle}>{rewrite.suggestedRewrite}</p>
                    <p className={styles.detailBody}>{rewrite.rationale}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {semantic.readabilityNotes.length > 0 && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Observaciones de legibilidad</h2>
              <ul className={styles.plainList}>
                {semantic.readabilityNotes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <DeterministicBreakdown detail={analysis.deterministicDetail} />

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Trazabilidad técnica</h2>
        <dl className={styles.metaList}>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Fecha de ejecución</dt>
            <dd className={`${styles.metaValue} tabular`}>
              {formatDateTime(analysis.createdAt)}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Modelo</dt>
            <dd className={styles.monoValue}>{analysis.modelName ?? 'Sin ejecución IA'}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Versión de puntaje</dt>
            <dd className={styles.monoValue}>{analysis.scoringVersion}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Versión de prompt</dt>
            <dd className={styles.monoValue}>{analysis.promptVersion}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Tokens (entrada / salida)</dt>
            <dd className={`${styles.metaValue} tabular`}>
              {inputTokens !== null || outputTokens !== null
                ? `${inputTokens ?? 0} / ${outputTokens ?? 0}`
                : '-'}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Duración</dt>
            <dd className={`${styles.metaValue} tabular`}>
              {durationMs !== null ? `${Math.round(durationMs)} ms` : '-'}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Clave de caché</dt>
            <dd className={styles.monoValue}>{analysis.cacheKey}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>Identificador</dt>
            <dd className={styles.monoValue}>{analysis.id}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}