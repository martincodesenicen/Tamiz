namespace Tamiz.Api.Domain.Entities;

public sealed class ApplicationNote
{
    public Guid Id { get; set; }

    public Guid JobApplicationId { get; set; }
    public JobApplication JobApplication { get; set; } = null!;

    public Guid AuthorId { get; set; }
    public User Author { get; set; } = null!;

    public string Body { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }
}