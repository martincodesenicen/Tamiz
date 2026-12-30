namespace Tamiz.Api.Services.Scoring;

public static class SkillCatalog
{
    // Equivalencias simétricas: ambos lados nombran la misma tecnología.
    public static readonly IReadOnlyList<string[]> SymmetricAliasGroups =
    [
        [".net", "dotnet"],
        ["asp.net", "aspnet"],
        ["asp.net core", "aspnet core", "asp net core"],
        ["c#", "csharp", "c-sharp"],
        ["entity framework core", "ef core", "efcore"],
        ["entity framework", "ef"],
        ["postgresql", "postgres"],
        ["sql server", "mssql", "ms sql server", "microsoft sql server"],
        ["javascript", "js"],
        ["typescript", "ts"],
        ["node.js", "nodejs", "node js"],
        ["react", "react.js", "reactjs"],
        ["angular", "angularjs"],
        ["vue", "vue.js", "vuejs"],
        ["next.js", "nextjs"],
        ["tailwind css", "tailwindcss", "tailwind"],
        ["html", "html5"],
        ["css", "css3"],
        ["mongodb", "mongo"],
        ["kubernetes", "k8s"],
        ["ci/cd", "ci-cd", "cicd", "continuous integration"],
        ["api rest", "apis rest", "rest api", "rest apis", "restful"],
        ["golang", "go"],
        ["github actions", "gh actions"],
        ["power bi", "powerbi"],
        ["xunit", "x-unit"],
        ["html/css", "html y css"]
    ];

    // Implicaciones direccionales estrictas: conocer la clave implica conocer el valor (nunca al revés).
    public static readonly IReadOnlyDictionary<string, string[]> ImpliedSkills =
        new Dictionary<string, string[]>(StringComparer.Ordinal)
        {
            ["asp.net core"] = ["asp.net", ".net"],
            ["asp.net"] = [".net"],
            ["entity framework core"] = ["entity framework"],
            ["postgresql"] = ["sql"],
            ["mysql"] = ["sql"],
            ["sql server"] = ["sql"],
            ["sqlite"] = ["sql"]
        };

    // Términos extraíbles desde RawDescription (se excluyen "c", "r" y "go" para evitar falsos positivos en prosa).
    public static readonly IReadOnlyList<string> ExtractableTechTerms =
    [
        "entity framework core", "github actions", "clean architecture", "sql server",
        "asp.net core", "entity framework", "tailwind css", "microservicios", "microservices",
        "spring boot", "visual studio", "azure devops", "google cloud", "power bi",
        "minimal apis", "problem details", "design patterns", "unit testing", "integration testing",
        "postgresql", "javascript", "typescript", "kubernetes", "playwright", "fluentvalidation",
        "automapper", "cloudflare", "prometheus", "elasticsearch", "opentelemetry",
        "asp.net", "ef core", "mongodb", "rabbitmq", "graphql", "dynamodb", "bigquery",
        "supabase", "firebase", "fastapi", "hibernate", "bitbucket", "terraform", "bootstrap",
        "selenium", "cypress", "nunit", "xunit", "mocha", "pytest", "postman", "swagger",
        "openapi", "angular", "react", "next.js", "node.js", "nestjs", "django", "laravel",
        "python", "golang", "kotlin", "docker", "gitlab", "github", "jenkins", "grafana",
        "vercel", "netlify", "heroku", "redis", "mysql", "sqlite", "oracle", "kafka",
        "oauth", "openid", "keycloak", "sentry", "linux", "nginx", "ci/cd", "api rest",
        "restful", "scrum", "kanban", "agile", "solid", "cqrs", "mediatr", "mapperly",
        "jquery", "svelte", "dotnet", "csharp", "c#", "c++", "f#", ".net", "java",
        "php", "ruby", "rust", "swift", "dart", "flutter", "vue", "html", "css", "sass",
        "sql", "nosql", "orm", "git", "jira", "trello", "aws", "azure", "gcp", "grpc",
        "rest", "soap", "jwt", "tls", "ssl", "sso", "rbac", "rls", "etl", "excel",
        "jest", "vitest", "tdd", "bdd", "ddd", "mvc", "json", "xml", "http"
    ];

    public static readonly IReadOnlySet<string> StopWords = new HashSet<string>(StringComparer.Ordinal)
    {
        // Español
        "para", "como", "con", "por", "sin", "sobre", "entre", "hasta", "desde", "hacia",
        "durante", "mediante", "según", "segun", "pero", "sino", "aunque", "porque", "cuando",
        "donde", "quien", "cual", "este", "esta", "estos", "estas", "esos", "esas", "todo",
        "toda", "todos", "todas", "otro", "otra", "otros", "otras", "mismo", "misma", "cada",
        "mucho", "poco", "algo", "nada", "solo", "mas", "menos", "muy", "bien", "tambien",
        "ademas", "buscar", "buscamos", "empresa", "equipo", "trabajo", "trabajar", "puesto",
        "perfil", "rol", "experiencia", "anos", "anio", "años", "requisito", "requisitos",
        "deseable", "deseables", "excluyente", "excluyentes", "obligatorio", "obligatorios",
        "modalidad", "remoto", "hibrido", "presencial", "horario", "jornada", "full", "time",
        "part", "beneficios", "salario", "sueldo", "ofrecemos", "valoramos", "tareas",
        "responsabilidades", "conocimientos", "habilidades", "nivel", "buen", "buena",
        "excelente", "area", "parte", "poder", "hacer", "tener", "estar", "debe", "deber",
        "somos", "estamos", "incorporar", "sumar", "sumate", "postular", "enviar",
        // Inglés
        "with", "from", "that", "this", "these", "those", "into", "your", "their", "about",
        "will", "have", "been", "were", "what", "when", "where", "which", "while", "more",
        "most", "some", "such", "other", "than", "then", "also", "able", "must", "should",
        "would", "could", "years", "year", "experience", "working", "work", "team", "role",
        "position", "company", "looking", "seeking", "strong", "good", "great", "skills",
        "skill", "requirements", "required", "preferred", "plus", "nice", "responsibilities",
        "benefits", "salary", "remote", "hybrid", "onsite", "knowledge", "ability", "using"
    };
}