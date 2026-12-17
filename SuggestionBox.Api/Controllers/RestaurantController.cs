using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SuggestionBox.Api.Data;
using SuggestionBox.Api.Models;
using System.ComponentModel.DataAnnotations;

namespace SuggestionBox.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class RestaurantsController : ControllerBase
{
    private readonly AppDbContext _db;

    public RestaurantsController(AppDbContext db) => _db = db;

    // Regular Mode: map markers + city directory below the map
    [HttpGet("active")]
    public async Task<IActionResult> GetActive([FromQuery] string? city = null)
    {
        var query = _db.Restaurants
            .Where(r => r.IsActive);

        if (!string.IsNullOrWhiteSpace(city))
        {
            var normalizedCity = city.Trim().ToLower();
            query = query.Where(r => r.City != null && r.City.ToLower() == normalizedCity);
        }

        var places = await query
            .OrderBy(r => r.Name)
            .Select(r => new ActiveRestaurantDto(
                r.Id,
                r.GooglePlaceId,
                r.Name,
                r.Address,
                r.City,
                r.Latitude,
                r.Longitude,
                r.IsActive,
                r.BusinessNote,
                r.Suggestions.Count
            ))
            .ToListAsync();

        return Ok(places);
    }

    // Check status + business note when searching or selecting any place
    [HttpGet("{googlePlaceId}")]
    public async Task<IActionResult> GetByPlaceId(string googlePlaceId)
    {
        var restaurant = await _db.Restaurants
            .FirstOrDefaultAsync(r => r.GooglePlaceId == googlePlaceId);

        if (restaurant is null)
        {
            return Ok(new RestaurantStatusDto(
                Id: null,
                GooglePlaceId: googlePlaceId,
                Name: null,
                Address: null,
                City: null,
                Latitude: null,
                Longitude: null,
                IsActive: false,
                BusinessNote: null
            ));
        }

        return Ok(new RestaurantStatusDto(
            restaurant.Id,
            restaurant.GooglePlaceId,
            restaurant.Name,
            restaurant.Address,
            restaurant.City,
            restaurant.Latitude,
            restaurant.Longitude,
            restaurant.IsActive,
            restaurant.BusinessNote
        ));
    }

    // Admin Mode: turn suggestions on or off for a place (upserts if new)
    [HttpPut("status")]
    public async Task<IActionResult> SetSuggestionStatus([FromBody] UpdateRestaurantStatusRequest req)
    {
        var restaurant = await _db.Restaurants
            .FirstOrDefaultAsync(r => r.GooglePlaceId == req.GooglePlaceId);

        if (restaurant is null)
        {
            restaurant = new Restaurant
            {
                GooglePlaceId = req.GooglePlaceId,
                Name = req.Name,
                Address = req.Address ?? string.Empty,
                City = string.IsNullOrWhiteSpace(req.City) ? "Austin, TX" : req.City.Trim(),
                Latitude = req.Latitude,
                Longitude = req.Longitude,
                IsActive = req.IsActive
            };
            _db.Restaurants.Add(restaurant);
        }
        else
        {
            restaurant.Name = req.Name;
            restaurant.Address = req.Address ?? restaurant.Address;
            restaurant.City = req.City ?? restaurant.City;
            restaurant.Latitude = req.Latitude ?? restaurant.Latitude;
            restaurant.Longitude = req.Longitude ?? restaurant.Longitude;
            restaurant.IsActive = req.IsActive;
        }

        await _db.SaveChangesAsync();

        return Ok(new RestaurantStatusDto(
            restaurant.Id,
            restaurant.GooglePlaceId,
            restaurant.Name,
            restaurant.Address,
            restaurant.City,
            restaurant.Latitude,
            restaurant.Longitude,
            restaurant.IsActive,
            restaurant.BusinessNote
        ));
    }

    // Owner Mode: update "notes from the business" prompt
    [HttpPatch("{id:int}/note")]
    public async Task<IActionResult> UpdateBusinessNote(int id, [FromBody] UpdateBusinessNoteRequest req)
    {
        var restaurant = await _db.Restaurants.FindAsync(id);
        if (restaurant is null)
        {
            return NotFound();
        }

        restaurant.BusinessNote = string.IsNullOrWhiteSpace(req.BusinessNote)
            ? null
            : req.BusinessNote.Trim();

        await _db.SaveChangesAsync();

        return Ok(new
        {
            restaurant.Id,
            restaurant.GooglePlaceId,
            restaurant.BusinessNote
        });
    }
}

public record ActiveRestaurantDto(
    int Id,
    string GooglePlaceId,
    string Name,
    string? Address,
    string? City,
    double? Latitude,
    double? Longitude,
    bool IsActive,
    string? BusinessNote,
    int SuggestionCount
);

public record RestaurantStatusDto(
    int? Id,
    string GooglePlaceId,
    string? Name,
    string? Address,
    string? City,
    double? Latitude,
    double? Longitude,
    bool IsActive,
    string? BusinessNote
);

public record UpdateRestaurantStatusRequest(
    [Required, MaxLength(255)] string GooglePlaceId,
    [Required, MaxLength(200)] string Name,
    [MaxLength(300)] string? Address,
    [MaxLength(120)] string? City,
    double? Latitude,
    double? Longitude,
    bool IsActive
);

public record UpdateBusinessNoteRequest(
    [MaxLength(400)] string? BusinessNote
);