<div align="center">

<img src="assets/logo.png" alt="Logo de Tamiz" width="96" height="96" />

# Tamiz

API REST en .NET 10 y PostgreSQL (Supabase) para evaluación y ranking ATS explicable de CVs, orientada tanto a candidatos como a recruiters.<br/>
Extrae texto de PDF/DOCX, aplica un motor determinista con límite por requisitos obligatorios, suma evaluación semántica con Gemini vía <code>IChatClient</code> y gestiona el pipeline de postulaciones con caché <code>SHA-256</code> y fallback persistido.

<br/>

![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?style=flat-square&logo=dotnet&logoColor=white&labelColor=111419)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-16A34A?style=flat-square&logo=supabase&logoColor=1FD666&labelColor=111419)
![Gemini](https://img.shields.io/badge/AI-Gemini%20via%20IChatClient-1E3A5F?style=flat-square&labelColor=111419)
![Tests](https://img.shields.io/badge/Tests-xUnit-16A34A?style=flat-square&labelColor=111419)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-30363D?style=flat-square&logo=vercel&logoColor=white&labelColor=111419)

<br/>

<a href="#qué-problema-resuelve">Qué resuelve</a> ·
<a href="#cómo-funciona">Cómo funciona</a> ·
<a href="#entidades-del-modelo">Entidades</a> ·
<a href="#endpoints">Endpoints</a> ·
<a href="#levantarla-y-probarla">Levantarla</a> ·
<a href="#estructura">Estructura</a> ·
<a href="#tests">Tests</a>

</div>

---

```shell
dotnet run --project src/Tamiz.Api
```

> [!NOTE]
> En local Kestrel levanta en el puerto que imprima la consola (o el configurado en `Properties/launchSettings.json`) y la referencia interactiva queda disponible en `/scalar/v1`. En producción en Vercel el contenedor toma el puerto desde la variable de entorno `PORT`.

## Qué problema resuelve

La mayoría de los filtros ATS funcionan como una caja negra: devuelven un porcentaje arbitrario sin explicar qué faltó, dejan pasar textos llenos de palabras clave sin evidencia y mezclan la lógica de negocio dentro del prompt de un LLM.

- **Para candidatos:** al postularse no hay forma de saber si el rechazo vino por un problema de lectura del PDF, por omitir un requisito excluyente o por cómo estaba redactada la experiencia.
- **Para recruiters:** revisar CVs a mano para una vacante abierta lleva horas, y pedirle un puntaje directo a una IA produce rankings inconsistentes entre corridas.
- **Privacidad e inyección de prompts:** mandar datos de contacto sin redactar o pegar el CV crudo como instrucciones expone PII y permite manipular el puntaje con texto oculto.

**Qué hace Tamiz:** separa el cálculo en dos capas. Primero extrae el texto real del CV (detectando alertas de formato ATS) y corre un motor determinista reproducible (`det-v1.0`) que valida requisitos obligatorios (*must-haves*), deseables y palabras clave. Después envía el texto ya redactado y aislado en delimitadores aleatorios a Gemini (`IChatClient`) únicamente para obtener sub-puntajes acotados, posibles equivalencias semánticas y devolución adaptada al rol (`Candidate` o `Recruiter`). La fórmula final y el tope por *must-haves* faltantes se ejecutan siempre en C#.

## Cómo funciona

1. **Parsing y control de formato:** al subir un CV en PDF (PdfPig) o DOCX (Open XML SDK) se valida firma de archivo y tamaño, se extrae texto normalizado en memoria, se calculan alertas de legibilidad ATS y se guarda el `ContentHash` (`SHA-256`).
2. **Caché por contenido y versión:** `AnalysisCacheKey` combina el hash del CV, el hash de la oferta, `ScoringVersion`, `PromptVersion` y `Audience`. Si ya existe una corrida `Completed` del mismo usuario con esa clave (y `forceReanalyze` es `false`), responde `200 OK` sin gastar tokens.
3. **Línea base determinista:** `DeterministicScorer` (`det-v1.0`) y `SkillMatcher` evalúan *must-haves*, *nice-to-haves* y keywords usando normalización y sinónimos canónicos. Si faltan requisitos obligatorios, aplica un tope estricto al puntaje final.
4. **Evaluación semántica aislada:** `SemanticPromptBuilder` redacta PII (`PiiRedactor.Redact`) y envuelve CV y oferta en tags con nonce aleatorio (`<cv_data_...>` / `<job_data_...>`). Gemini devuelve solo 3 sub-puntajes acotados (`technicalEquivalenceScore` 0–40, `evidenceDepthScore` 0–35, `roleCoherenceScore` 0–25) y la salida específica según audiencia.
5. **Validación y fallback persistido:** `SemanticResponseParser` valida tipos, rangos y filtra equivalencias que no correspondan a un *must-have* realmente faltante. Si Gemini falla por timeout, rate limit o configuración, la corrida queda en `PendingSemantic`; si devuelve JSON inválido, fuera de esquema o truncado, queda en `SemanticFailed`. En ambos casos se preserva el score determinista y se puede reintentar luego.

**Regla de tope por *must-haves* (se aplica incluso si la IA puntúa alto):**

| Must-haves faltantes | Tope máximo sobre `FinalScore` | Comportamiento |
| :---: | :---: | :--- |
| `0` | Sin tope (`100`) | Se aplica la combinación normal determinista + IA |
| `1` | **`60`** | La IA puede sumar señal o señalar equivalencias, pero no levanta el tope |
| `2 o más` | **`45`** | Queda registrado `mustHaveCapApplied = true` con motivo y límite |

## Entidades del modelo

Las tablas se configuran con Fluent API en EF Core, usan tipos relacionales, `text[]` y `jsonb` en PostgreSQL y tienen Row Level Security (RLS) habilitado en Supabase.

### `User` (`Users`)
Cuenta autenticada que posee sus documentos, vacantes y corridas de análisis.
- Roles (`UserRole`): `Candidate`, `Recruiter` o `Admin`. El rol define las políticas de autorización y fija la `Audience` de cada análisis (nunca se lee desde el body de la request).

### `CvDocument` (`CvDocuments`)
CV cargado por un candidato o por un recruiter (subida externa para evaluar en una vacante).
- Guarda texto normalizado (`ExtractedText`), formato de origen (`CvSourceFormat`), páginas (`PageCount`), alertas de lectura ATS (`FormatWarnings`), etiqueta (`Label`), propietario (`OwnerId`) y `ContentHash` (`SHA-256`) para caché y control de duplicados.

### `JobPosting` (`JobPostings`)
Oferta laboral cargada para comparar contra un CV.
- Campos clave: `OwnerId`, `Title`, `CompanyName`, `Kind` (`RecruiterVacancy` o de práctica del candidato), `Status` (`Open`, etc.), `PublicSlug` (habilita vista y postulación pública cuando está abierta), `RawDescription`, `MustHaveSkills` (`text[]`), `NiceToHaveSkills` (`text[]`) y `ContentHash`.

### `AnalysisRun` (`AnalysisRuns`)
Registro de cada ejecución del motor híbrido sobre un par `(CvDocument, JobPosting)`.
- Estados (`AnalysisStatus`): `Completed`, `PendingSemantic` (fallo de red, timeout, `429`, `AI_DISABLED`, `AWAITING_RECRUITER_REVIEW` o `BATCH_TIME_BUDGET_EXCEEDED`) o `SemanticFailed` (JSON inválido, esquema incorrecto o respuesta bloqueada/truncada).
- Campos clave: `InitiatedByUserId`, `Audience` (`Candidate` | `Recruiter`), `CacheKey`, `DeterministicScore`, `AiScore`, `RawCombinedScore`, `FinalScore`, `MustHavesTotal`, `MustHavesMet`, `AllMustHavesMet`, `ScoringVersion`, `PromptVersion`, `ModelName`, `InputTokens`, `OutputTokens`, `DurationMs`, `DeterministicDetail` (`jsonb`) y `SemanticDetail` (`jsonb`).
- Ejemplo de salida en `semanticDetail` para `Candidate` vs `Recruiter`:
  ```json
  {
    "subScores": {
      "technicalEquivalence": 30,
      "evidenceDepth": 25,
      "roleCoherence": 20,
      "total": 75
    },
    "possibleMustHaveEquivalences": [
      {
        "missingSkill": "ASP.NET Core",
        "equivalentInCv": "APIs REST con C#",
        "evidenceQuote": "Diseñé APIs REST con C# para gestión de stock.",
        "confidence": "high"
      }
    ],
    "readabilityNotes": ["El CV no presenta problemas de lectura."],
    "improvementSuggestions": ["Cuantificar la latencia reducida en tus APIs."],
    "achievementRewrites": [
      {
        "originalExcerpt": "Hice APIs en C#",
        "suggestedRewrite": "Desarrollé APIs REST en C# con pruebas unitarias.",
        "rationale": "Aporta claridad técnica y precisión."
      }
    ],
    "executiveSummary": null,
    "interviewQuestions": []
  }
  ```
  En audiencia `Recruiter`, `improvementSuggestions` y `achievementRewrites` quedan vacíos y se completan `executiveSummary` (3–5 líneas) e `interviewQuestions` (3–5 preguntas con foco de validación).

### `JobApplication` (`JobApplications`)
Vínculo entre una vacante de recruiter y un CV postulado (subido por el recruiter o enviado por un candidato a través del `PublicSlug`).
- Campos clave: `JobPostingId`, `CvDocumentId`, `CandidateUserId` (`null` si fue carga externa del recruiter), `LatestAnalysisRunId`, `Status`, `CreatedAt`, `UpdatedAt`.
- Transiciones permitidas (`PipelineRules.CanTransition`):

| Estado actual | Transiciones válidas |
| :--- | :--- |
| `New` | `Shortlisted`, `Interview`, `Rejected` |
| `Shortlisted` | `Interview`, `Hired`, `Rejected` |
| `Interview` | `Shortlisted`, `Hired`, `Rejected` |
| `Rejected` | `New`, `Shortlisted` |
| `Hired` | Estado terminal (sin transiciones salientes) |

### `ApplicationNote` (`ApplicationNotes`)
Notas privadas del recruiter asociadas a una postulación (`JobApplicationId`, `AuthorId`, `Body`, `CreatedAt`, límite de `2000` caracteres). Nunca se exponen al candidato ni se escriben en los logs.

## Endpoints

### Salud, identidad, CVs y ofertas

| Ruta base | Auth | Qué cubre |
| :--- | :---: | :--- |
| `GET /health` | Pública | Health check del servicio |
| `/api/auth` | Pública / `JWT` | Registro y login con emisión de JWT (roles `Candidate` / `Recruiter`) |
| `/api/cvs` | `JWT` | Carga de PDF/DOCX o texto plano, extracción con alertas de formato, listado paginado y borrado |
| `/api/jobs` | `JWT` / Pública | Gestión de ofertas propias, vacantes de recruiter con `PublicSlug` y consulta pública |

### Análisis híbrido (`/api/analyses`)

| Método | Ruta | Auth | Descripción |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/analyses/deterministic-preview` | `Candidate` \| `Recruiter` | Calcula solo la línea base determinista (sin persistir ni consumir tokens) |
| `POST` | `/api/analyses` | `Candidate` \| `Recruiter` | Ejecuta análisis híbrido con caché `SHA-256` (`forceReanalyze` opcional) y fallback |
| `GET` | `/api/analyses/compare?jobPostingId=` | `Candidate` \| `Recruiter` | Compara cronológicamente hasta 50 corridas propias contra la misma oferta (`deltaFinalScore`, `newlyMatchedMustHaves`) |
| `GET` | `/api/analyses` | `Candidate` \| `Recruiter` | Historial paginado con filtros `jobPostingId`, `cvDocumentId` y `status` |
| `GET` | `/api/analyses/{id:guid}` | `Candidate` \| `Recruiter` | Detalle completo de una corrida propia (`404` si no existe o es ajena) |
| `POST` | `/api/analyses/{id:guid}/retry-semantic` | `Candidate` \| `Recruiter` | Reintenta la capa de IA sobre corridas en `PendingSemantic` o `SemanticFailed` (`409` si ya está `Completed`) |

### Pipeline de postulaciones (`/api/jobs` y `/api/applications`)

| Método | Ruta | Auth | Descripción |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/jobs/{jobId:guid}/applications` | `Recruiter` | Asocia un CV propio a una vacante y ejecuta análisis (`analyzeWithAi` por defecto `true`) |
| `POST` | `/api/jobs/{jobId:guid}/applications/batch` | `Recruiter` | Procesa hasta 5 CVs en secuencia con presupuesto de 25 s para IA y resultado por ítem |
| `GET` | `/api/jobs/{jobId:guid}/applications` | `Recruiter` | Ranking paginado con filtros `minScore`, `status`, `onlyMustHavesMet`, `sortBy` (`score` \| `createdAt` \| `updatedAt`) y `sortDir` |
| `POST` | `/api/jobs/public/{slug}/apply` | `Candidate` | Postulación a vacante abierta (calcula base determinista, sin disparar IA) |
| `GET` | `/api/applications/mine` | `Candidate` | Postulaciones enviadas por el candidato (sin scores, resumen ni notas internas) |
| `GET` | `/api/applications/{applicationId:guid}` | `Recruiter` | Detalle de la postulación, texto del CV, último análisis y notas |
| `POST` | `/api/applications/{applicationId:guid}/analyze` | `Recruiter` | Ejecuta o recalcula el análisis con audiencia `Recruiter` (`forceReanalyze` opcional) |
| `PATCH` | `/api/applications/{applicationId:guid}/status` | `Recruiter` | Cambia estado validando `PipelineRules.CanTransition` (`409` si es inválida) |
| `DELETE` | `/api/applications/{applicationId:guid}` | `Recruiter` | Elimina la postulación y sus notas privadas |
| `GET` · `POST` | `/api/applications/{applicationId:guid}/notes` | `Recruiter` | Listado paginado y alta de notas privadas (máx. 2000 caracteres) |
| `DELETE` | `/api/applications/{applicationId:guid}/notes/{noteId:guid}` | `Recruiter` | Elimina una nota privada propia |

## Levantarla y probarla

**Requisitos:** .NET 10 SDK y PostgreSQL (en Supabase: puerto `6543` Transaction pooler en runtime y `5432` Session pooler para migraciones). La clave de Gemini es opcional: si falta o `Ai:Enabled` es `false`, la API arranca igual y degrada los análisis a `PendingSemantic`.

Los defaults no secretos ya viven en `src/Tamiz.Api/appsettings.json`:

```json
"Ai": {
  "Enabled": true,
  "Provider": "Gemini",
  "Model": "gemini-3.5-flash-lite",
  "BaseUrl": "[https://generativelanguage.googleapis.com/v1beta/](https://generativelanguage.googleapis.com/v1beta/)",
  "TimeoutSeconds": 20,
  "MaxOutputTokens": 1800,
  "MaxCvInputChars": 24000,
  "MaxJobInputChars": 12000,
  "Temperature": 0.1,
  "PromptVersion": "sem-v1.0"
}
```

Cargá los secretos en `user-secrets` y aplicá migraciones:

```shell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<connection-string-6543>" --project src/Tamiz.Api
dotnet user-secrets set "Jwt:SigningKey" "$(openssl rand -base64 48)" --project src/Tamiz.Api
dotnet user-secrets set "Ai:ApiKey" "<gemini-api-key>" --project src/Tamiz.Api

dotnet ef database update --project src/Tamiz.Api
dotnet run --project src/Tamiz.Api
```

> [!TIP]
> Para verificar qué claves cargaste sin imprimir sus valores: `dotnet user-secrets list --project src/Tamiz.Api | cut -d= -f1`.

<details>
<summary><b>Deploy en Vercel (contenedor)</b></summary>

<br/>

El proyecto despliega con `Dockerfile` multi-stage y runtime basado en contenedor en Vercel. Definí las variables en **Settings → Environment Variables** usando doble guion bajo:

- `ConnectionStrings__DefaultConnection` (puerto `6543` en Supabase)
- `Jwt__SigningKey`
- `Ai__ApiKey`
- `Ai__Model` (opcional si querés sobreescribir el default de `appsettings.json`)

Después de agregar o rotar variables hay que ejecutar **Redeploy** para que el contenedor las tome. En producción, Kestrel lee la variable `PORT` que inyecta la plataforma.

</details>

### Ejemplos rápidos

Ejecutar un análisis híbrido (usando el JWT obtenido en `/api/auth`):

```shell
curl -i -X POST http://localhost:<puerto>/api/analyses \
  -H "Authorization: Bearer <tu-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"cvDocumentId":"<cv-guid>","jobPostingId":"<job-guid>","forceReanalyze":false}'
```

Comparar versiones de CV contra la misma oferta:

```shell
curl -i "http://localhost:<puerto>/api/analyses/compare?jobPostingId=<job-guid>" \
  -H "Authorization: Bearer <tu-jwt>"
```

Agregar un lote chico de postulaciones (máximo 5 CVs) y consultar el ranking filtrado:

```shell
curl -i -X POST http://localhost:<puerto>/api/jobs/<job-guid>/applications/batch \
  -H "Authorization: Bearer <recruiter-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"cvDocumentIds":["<cv-1>","<cv-2>","<cv-3>"],"analyzeWithAi":true}'

curl -i "http://localhost:<puerto>/api/jobs/<job-guid>/applications?minScore=40&onlyMustHavesMet=false&sortBy=score&sortDir=desc&page=1&pageSize=20" \
  -H "Authorization: Bearer <recruiter-jwt>"
```

## Estructura

```text
Tamiz/
├── src/Tamiz.Api/
│   ├── Common/
│   │   ├── Pagination/         # PagedResponse
│   │   ├── Security/           # AuthorizationPolicies y helpers de claims
│   │   ├── Text/               # ContentHasher (SHA-256) y PiiRedactor
│   │   └── Validation/         # ValidationFilter (FluentValidation)
│   ├── Domain/
│   │   ├── Entities/           # User, CvDocument, JobPosting, AnalysisRun, JobApplication, ApplicationNote
│   │   └── Enums/              # UserRole, AnalysisAudience, AnalysisStatus, ApplicationStatus, etc.
│   ├── Features/
│   │   ├── Auth/ · Health/ · Cvs/ · Jobs/
│   │   ├── Analyses/           # AnalysisRunner, AnalysisComparisonBuilder, contratos y endpoints
│   │   └── Pipeline/           # PipelineRules, contratos, validadores y endpoints
│   ├── Persistence/            # TamizDbContext, configuraciones Fluent API y migraciones (con RLS)
│   ├── Services/
│   │   ├── Ai/                 # AiOptions, GeminiRestChatClient, SemanticPromptBuilder, SemanticResponseParser, ChatClientSemanticEvaluator
│   │   ├── Parsing/            # Extracción PDF/DOCX (PdfPig, Open XML SDK) y alertas ATS
│   │   └── Scoring/            # DeterministicScorer, ScoringOptions, SkillMatcher, SkillCatalog
│   ├── Program.cs
│   └── appsettings.json
├── tests/Tamiz.Tests/
│   ├── Analysis/               # AnalysisCacheKeyTests, SemanticResponseParserTests, SemanticEvaluatorTests
│   ├── Pipeline/               # PipelineRulesAndValidatorsTests, AnalysisComparisonBuilderTests
│   └── Parsing/ · Scoring/     # Validación de extracción, normalización, pesos y topes
├── Dockerfile
└── vercel.json
```

## Tests

Corren offline (sin PostgreSQL y sin consumir cuota de Gemini gracias a `FakeChatClient`):

```shell
dotnet test
```

| Suite | Tests | Qué cubre |
| :--- | :---: | :--- |
| `AnalysisCacheKeyTests` | 1 | Determinismo de clave `SHA-256` y diferenciación por audiencia y versiones |
| `SemanticResponseParserTests` | 4 | Limpieza de fences markdown, sub-puntajes fuera de rango/faltantes, filtrado de equivalencias y esquema por audiencia |
| `SemanticEvaluatorTests` | 5 | Redacción de PII, delimitadores, cap mantenido con IA alta, timeout, `429`, JSON inválido y `Enabled = false` |
| `PipelineRulesAndValidatorsTests` | 15 | Matriz completa de transiciones (`13` casos), tope de lote (`5`) y validación de notas privadas |
| `AnalysisComparisonBuilderTests` | 1 | Deltas determinista/IA/final y `newlyMatchedMustHaves` entre versiones de CV |
| `Parsing` · `Scoring` | — | Firma/extracción de PDF y DOCX, alertas ATS, `SkillMatcher`, `det-v1.0` y topes `60` / `45` |

---

<div align="center">
  <sub>Bugs o sugerencias: abrí un issue o mandá un PR.</sub>
</div>