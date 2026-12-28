using Microsoft.EntityFrameworkCore;

namespace Tamiz.Api.Persistence;

public sealed class TamizDbContext(DbContextOptions<TamizDbContext> options) : DbContext(options)
{
}