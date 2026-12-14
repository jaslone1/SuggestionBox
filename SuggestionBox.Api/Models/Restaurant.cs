namespace SuggestionBox.Api.Models;

public class Restaurant
{
    public int Id { get; set; }
    public string GooglePlaceId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;

    public List<Suggestion> Suggestions { get; set; } = new();
}