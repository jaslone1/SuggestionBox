namespace SuggestionBox.Api.Models;
using System.ComponentModel.DataAnnotations;

public class Suggestion
{
    public int Id { get; set; }
    
    [MaxLength(500)]
    public string Content { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public int RestaurantId { get; set; }
    public Restaurant? Restaurant { get; set; }
}