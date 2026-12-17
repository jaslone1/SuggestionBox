namespace SuggestionBox.Api.Models;

public class Restaurant
{
    public int Id { get; set; }
    public string GooglePlaceId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = "Austin, TX";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public bool IsActive { get; set; } = false;
    public string? BusinessNote { get; set; }
    public List<Suggestion> Suggestions { get; set; } = new();
}