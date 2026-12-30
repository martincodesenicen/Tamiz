using Microsoft.Extensions.AI;

namespace Tamiz.Api.Services.Ai;

public static class AiServiceCollectionExtensions
{
    public static IServiceCollection AddAiServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<AiOptions>()
            .Bind(configuration.GetSection(AiOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddHttpClient<GeminiRestChatClient>();
        services.AddTransient<IChatClient>(sp => sp.GetRequiredService<GeminiRestChatClient>());
        services.AddScoped<ISemanticEvaluator, ChatClientSemanticEvaluator>();

        return services;
    }
}