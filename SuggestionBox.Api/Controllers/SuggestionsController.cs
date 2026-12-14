using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SuggestionBox.Api.Data;
using SuggestionBox.Api.Models;
using System.ComponentModel.DataAnnotations;

namespace SuggestionBox.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SuggestionsController : ControllerBase
{
    private readonly AppDbContext _db;

    public SuggestionsController(AppDbContext db) => _db = db;

    [HttpGet("{googlePlaceId}")]
    public async Task<IActionResult> GetByPlace(string googlePlaceId)
    {
        var restaurant = await _db.Restaurants
            .Include(r => r.Suggestions)
            .FirstOrDefaultAsync(r => r.GooglePlaceId == googlePlaceId);

        return Ok(restaurant?.Suggestions ?? new List<Suggestion>());
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateSuggestionRequest req)
    {
        var restaurant = await _db.Restaurants
            .FirstOrDefaultAsync(r => r.GooglePlaceId == req.GooglePlaceId);

        if (restaurant is null)
        {
            restaurant = new Restaurant
            {
                GooglePlaceId = req.GooglePlaceId,
                Name = req.RestaurantName,
                Address = req.Address
            };
            _db.Restaurants.Add(restaurant);
            await _db.SaveChangesAsync();
        }

        var suggestion = new Suggestion
        {
            Content = req.Content,
            RestaurantId = restaurant.Id
        };

        _db.Suggestions.Add(suggestion);
        await _db.SaveChangesAsync();

        return Ok(suggestion);
    }
}

public record CreateSuggestionRequest(
    [Required, MaxLength(255)] string GooglePlaceId,
    [Required, MaxLength(200)] string RestaurantName,
    [MaxLength(300)] string Address,
    [Required, MinLength(1), MaxLength(500)] string Content
);