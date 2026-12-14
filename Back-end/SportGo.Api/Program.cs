using Npgsql;
using SportGo.Api.Configurations;
using SportGo.Api.Data;
using SportGo.Api.Repositories;
using SportGo.Api.Services;
var builder = WebApplication.CreateBuilder(args);
var configuredPort = builder.Configuration["PORT"];
if (!string.IsNullOrWhiteSpace(configuredPort))
{
    if (!int.TryParse(configuredPort, out var port) || port is < 1 or > 65535)
    {
        throw new InvalidOperationException("PORT must be an integer between 1 and 65535.");
    }
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}
builder.Services.AddSingleton<NpgsqlDataSource>(_ =>
    DatabaseConfiguration.CreateDataSource(builder.Configuration, builder.Environment));

builder.Services.AddSingleton<DbConnectionFactory>();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<RegistrationFlowStore>();
builder.Services.AddScoped<CatalogRepository>();
builder.Services.AddScoped<BookingRepository>();
builder.Services.AddScoped<BookingService>();
builder.Services.AddScoped<PaymentRepository>();
builder.Services.AddScoped<VnPayService>();
builder.Services.AddHttpClient(nameof(VnPayService), client => client.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddScoped<ManagementRepository>();
builder.Services.AddScoped<CustomerRepository>();
builder.Services.AddScoped<HostOperationsRepository>();
builder.Services.AddScoped<AdminOperationsRepository>();
builder.Services.AddScoped<VoucherRepository>();
builder.Services.AddHttpClient<IEmailService, EmailService>(client => client.Timeout = TimeSpan.FromSeconds(15))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddHostedService<MailWorker>();
builder.AddSupabaseAuthentication();

// Add services to the container.

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
if (builder.Environment.IsDevelopment() && origins.Length == 0)
{
    origins =
    [   "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:3000",
        "http://127.0.0.1:3000"

    ];
}
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();
if (app.Environment.IsProduction())
{
    // Validate connection settings and the CA path before the service starts accepting traffic.
    _ = app.Services.GetRequiredService<NpgsqlDataSource>();
}
app.UseExceptionHandler();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
