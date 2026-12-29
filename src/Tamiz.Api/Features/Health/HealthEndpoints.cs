using Microsoft.EntityFrameworkCore;
using Tamiz.Api.Persistence;

namespace Tamiz.Api.Features.Health;

public static class HealthEndpoints
{
    public static IEndpointRouteBuilder MapHealthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/health").WithTags("Health").AllowAnonymous();

        group.MapGet("/live", () => Results.Ok(new
        {
            status = "ok",
            timestamp = DateTimeOffset.UtcNow
        }))
        .WithSummary("Liveness check: verifica que el proceso HTTP responda sin consultar la base.");

        group.MapGet("", async (
            TamizDbContext db,
            ILoggerFactory loggerFactory,
            CancellationToken ct) =>
        {
            var logger = loggerFactory.CreateLogger("Tamiz.Health");
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(5));

            try
            {
                await db.Database.ExecuteSqlRawAsync("SELECT 1", timeoutCts.Token);

                return Results.Ok(new
                {
                    status = "ok",
                    database = "up",
                    timestamp = DateTimeOffset.UtcNow
                });
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                logger.LogError(ex, "Health check falló al consultar PostgreSQL.");

                return Results.Json(new
                {
                    status = "degraded",
                    database = "down",
                    timestamp = DateTimeOffset.UtcNow
                }, statusCode: StatusCodes.Status503ServiceUnavailable);
            }
        })
        .WithSummary("Readiness check: valida conectividad real con Supabase mediante SELECT 1.");

        return app;
    }
}