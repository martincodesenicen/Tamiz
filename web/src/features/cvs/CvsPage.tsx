import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { toNumber } from '../../common/api/numeric';
import type { CvSummaryResponse } from '../../common/api/types';
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Pagination,
  SkeletonRows,
  StatusTag,
  useToast,
  type DataTableColumn,
} from '../../common/components';
import {
  cvFormatLabels,
  formatBytes,
  formatDateTime,
  shortHash,
} from '../../common/lib/format';
import { deleteCv, fetchCvs } from './api';
import { CvUploadDialog } from './CvUploadDialog';
import styles from './CvsPage.module.css';

const PAGE_SIZE = 12;

export function CvsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const rawPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const [uploadOpen, setUploadOpen] = useState(false);
  const [targetDelete, setTargetDelete] = useState<CvSummaryResponse | null>(null);

  const cvsQuery = useQuery({
    queryKey: ['cvs', page, PAGE_SIZE],
    queryFn: ({ signal }) => fetchCvs(page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCv(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cvs'] });
      void queryClient.invalidateQueries({ queryKey: ['candidate-cvs-picker'] });
      setTargetDelete(null);
      notify('CV eliminado.', 'success');
    },
  });

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setSearchParams(next);
  };

  const columns: DataTableColumn<CvSummaryResponse>[] = [
    {
      key: 'label',
      header: 'Documento',
      render: (cv) => (
        <div className={styles.nameCell}>
          <Link to={`/cvs/${cv.id}`} className={styles.nameLink}>
            {cv.label}
          </Link>
          <span className={styles.fileMeta}>{cv.originalFileName}</span>
          <span className={styles.hash}>{shortHash(cv.contentHash, 12)}</span>
        </div>
      ),
    },
    {
      key: 'format',
      header: 'Formato',
      render: (cv) => <StatusTag tone="neutral">{cvFormatLabels[cv.sourceFormat]}</StatusTag>,
    },
    {
      key: 'size',
      header: 'Tamaño',
      align: 'right',
      render: (cv) => <span className="tabular">{formatBytes(cv.sizeBytes)}</span>,
    },
    {
      key: 'warnings',
      header: 'Alertas ATS',
      align: 'right',
      render: (cv) => {
        const count = toNumber(cv.warningCount);
        return (
          <StatusTag tone={count > 0 ? 'warning' : 'success'}>
            {count > 0 ? `${count} alerta${count === 1 ? '' : 's'}` : 'Sin alertas'}
          </StatusTag>
        );
      },
    },
    {
      key: 'createdAt',
      header: 'Cargado',
      align: 'right',
      render: (cv) => <span className="tabular">{formatDateTime(cv.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (cv) => (
        <div className={styles.rowActions}>
          <Link
            to={`/analisis/nuevo?cvDocumentId=${encodeURIComponent(cv.id)}`}
            className={styles.inlineLink}
          >
            Analizar
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              deleteMutation.reset();
              setTargetDelete(cv);
            }}
          >
            Eliminar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <PageHeader
        title="CVs"
        description="Biblioteca de currículums extraídos con verificación de lectura ATS."
        actions={
          <Button variant="primary" onClick={() => setUploadOpen(true)}>
            Agregar CV
          </Button>
        }
      />

      {cvsQuery.isPending ? (
        <SkeletonRows count={5} label="Cargando CVs" />
      ) : cvsQuery.isError ? (
        <ErrorBanner error={cvsQuery.error} onRetry={() => void cvsQuery.refetch()} />
      ) : cvsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={<FileText aria-hidden="true" />}
          title={page > 1 ? 'No hay CVs en esta página' : 'Todavía no cargaste ningún CV'}
          description={
            page > 1
              ? 'Volvé a la primera página para revisar tus documentos.'
              : 'Subí un archivo PDF, DOCX o TXT, o pegá el texto plano para iniciar análisis y postulaciones.'
          }
          action={
            page > 1 ? (
              <Button variant="secondary" onClick={() => handlePageChange(1)}>
                Volver a la primera página
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setUploadOpen(true)}>
                Agregar primer CV
              </Button>
            )
          }
        />
      ) : (
        <>
          <DataTable
            caption="Listado paginado de CVs"
            columns={columns}
            rows={cvsQuery.data.items}
            rowKey={(cv) => cv.id}
          />
          {cvsQuery.isFetching && (
            <p className={styles.loadingNote} aria-live="polite">
              Actualizando listado...
            </p>
          )}
          <Pagination
            page={toNumber(cvsQuery.data.page)}
            totalPages={toNumber(cvsQuery.data.totalPages)}
            totalItems={toNumber(cvsQuery.data.totalItems)}
            onPageChange={handlePageChange}
            disabled={cvsQuery.isFetching}
          />
        </>
      )}

      <CvUploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />

      <ConfirmDialog
        open={targetDelete !== null}
        onClose={() => {
          if (!deleteMutation.isPending) {
            deleteMutation.reset();
            setTargetDelete(null);
          }
        }}
        onConfirm={() => {
          if (targetDelete) {
            deleteMutation.mutate(targetDelete.id);
          }
        }}
        title="Eliminar CV"
        description={
          targetDelete
            ? `Se eliminará "${targetDelete.label}". Si está asociado a postulaciones o registros protegidos, el servidor rechazará la operación.`
            : ''
        }
        confirmLabel="Eliminar"
        destructive
        busy={deleteMutation.isPending}
        error={deleteMutation.error}
      />
    </section>
  );
}