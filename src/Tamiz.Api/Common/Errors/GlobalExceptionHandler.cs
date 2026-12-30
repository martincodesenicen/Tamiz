using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Tamiz.Api.Common.Errors;

public sealed class GlobalExceptionHandler(
    IProblemDetailsService problemDetailsService,
    ILogger<GlobalExceptionHandler> logger,
    IHostEnvironment environment) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
		if (exception is BadHttpRequestException badRequest)
				{
					httpContext.Response.StatusCode = badRequest.StatusCode;

					return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
					{
						HttpContext = httpContext,
						Exception = exception,
						ProblemDetails = new ProblemDetails
						{
							Status = badRequest.StatusCode,
							Title = "Solicitud inválida",
							Detail = environment.IsDevelopment()
								? badRequest.Message
								: "La solicitud no cumple el formato o tamaño esperado."
						}
					});
				}
        logger.LogError(
            exception,
            "Excepción no controlada en {Method} {Path}",
            httpContext.Request.Method,
            httpContext.Request.Path);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Error interno del servidor",
                Detail = environment.IsDevelopment()
                    ? exception.Message
                    : "Ocurrió un error inesperado al procesar la solicitud.",
                Type = "https://datatracker.ietf.org/doc/html/rfc9110#section-15.6.1"
            }
        });
    }
}