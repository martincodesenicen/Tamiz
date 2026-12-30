import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import styles from './LandingPage.module.css';

export function LandingPage() {
  const { status, user } = useAuth();
  const isAuthenticated = status === 'authenticated' && user !== null;

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <h1 className={styles.title}>Evaluación ATS explicable para CVs y vacantes.</h1>
        <p className={styles.lead}>
          Tamiz evalúa compatibilidad combinando verificación determinista de requisitos y revisión
          semántica acotada, con vistas diferenciadas para candidatos y recruiters.
        </p>
        <div className={styles.heroActions}>
          {isAuthenticated ? (
            <Link to="/cuenta" className={styles.primaryLink}>
              Ir a mi cuenta
            </Link>
          ) : (
            <Link to="/registro" className={styles.primaryLink}>
              Crear cuenta
            </Link>
          )}
          <Link to="/vacantes" className={styles.secondaryLink}>
            Explorar vacantes
          </Link>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Cómo funciona la evaluación</h2>
        <div className={styles.rows}>
          <div className={styles.row}>
            <span className={styles.rowTerm}>Filtro determinista</span>
            <p className={styles.rowDetail}>
              Compara requisitos obligatorios, deseables y palabras clave del aviso mediante reglas
              reproducibles. Cuando faltan requisitos obligatorios, aplica un tope sobre el puntaje
              final.
            </p>
          </div>
          <div className={styles.row}>
            <span className={styles.rowTerm}>Revisión semántica</span>
            <p className={styles.rowDetail}>
              La IA pondera equivalencias técnicas, profundidad de evidencia y coherencia con el
              puesto dentro de un margen acotado. Si el proveedor no responde, se conserva el
              resultado determinista.
            </p>
          </div>
          <div className={styles.row}>
            <span className={styles.rowTerm}>Salidas por rol</span>
            <p className={styles.rowDetail}>
              Cada candidato recibe advertencias de legibilidad y mejoras concretas para su CV. Los
              recruiters acceden al resumen ejecutivo, preguntas de entrevista y notas internas del
              pipeline.
            </p>
          </div>
        </div>
      </section>

      <section className={styles.sectionLast}>
        <h2 className={styles.sectionTitle}>Dos recorridos sobre un mismo motor</h2>
        <div className={styles.audiences}>
          <div className={styles.audienceColumn}>
            <h3 className={styles.audienceTitle}>Candidatos</h3>
            <p className={styles.audienceText}>
              Revisá alertas de lectura ATS en tus documentos, evaluá tu encaje contra avisos
              guardados, compará cambios entre versiones y postulate a vacantes abiertas.
            </p>
            {!isAuthenticated && (
              <Link to="/registro?role=Candidate" className={styles.audienceLink}>
                Registrar cuenta de candidato
              </Link>
            )}
          </div>

          <div className={styles.audienceColumn}>
            <h3 className={styles.audienceTitle}>Recruiters</h3>
            <p className={styles.audienceText}>
              Publicá vacantes con enlace compartible, sumá postulantes en lote, ordená el ranking
              según puntaje y requisitos cumplidos, y administrá estados y notas privadas.
            </p>
            {!isAuthenticated && (
              <Link to="/registro?role=Recruiter" className={styles.audienceLink}>
                Registrar cuenta de recruiter
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}