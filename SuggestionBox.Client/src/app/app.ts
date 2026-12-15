import { Component, ElementRef, ViewChild, AfterViewInit, NgZone, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { environment } from '../environments/environment';

interface SelectedPlace {
  placeId: string;
  name: string;
  address: string;
}

interface SuggestionItem {
  id: number;
  content: string;
  createdAt?: string;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, GoogleMap, MapMarker],
  template: `
    <div style="max-width: 800px; margin: 2rem auto; font-family: sans-serif;">
      <h1>Restaurant Suggestion Box</h1>

      <div #autocompleteContainer style="width: 100%; margin-bottom: 1rem;"></div>

      @if (isMapReady()) {
        <google-map height="350px" width="100%" [center]="center()" [zoom]="14">
          @if (selectedPlace(); as place) {
            <map-marker [position]="center()" [title]="place.name"></map-marker>
          }
        </google-map>
      }

      @if (selectedPlace(); as place) {
        <div style="margin-top: 1.5rem; padding: 1rem; border: 1px solid #ccc; border-radius: 6px;">
          <h2>{{ place.name }}</h2>
          <p>{{ place.address }}</p>

          <textarea
            [(ngModel)]="suggestionText"
            rows="3"
            placeholder="How could this establishment improve?"
            style="width: 100%; padding: 0.5rem; margin-top: 0.5rem; box-sizing: border-box;"
          ></textarea>
          <button (click)="submitSuggestion()" style="margin-top: 0.5rem; padding: 0.5rem 1rem; cursor: pointer;">
            Submit Suggestion
          </button>

          <h3>Existing Suggestions</h3>
          @if (suggestions().length === 0) {
            <p style="color: #666;">No suggestions yet. Be the first to leave one!</p>
          } @else {
            <ul>
              @for (item of suggestions(); track item.id) {
                <li>{{ item.content }}</li>
              }
            </ul>
          }
        </div>
      }
    </div>
  `
})
export class App implements AfterViewInit {
  @ViewChild('autocompleteContainer') autocompleteContainer!: ElementRef<HTMLDivElement>;

  private http = inject(HttpClient);
  private ngZone = inject(NgZone);
  private apiUrl = environment.apiUrl;

  isMapReady = signal(false);
  center = signal<google.maps.LatLngLiteral>({ lat: 30.2672, lng: -97.7431 });
  selectedPlace = signal<SelectedPlace | null>(null);
  suggestions = signal<SuggestionItem[]>([]);
  suggestionText = '';

  ngAfterViewInit(): void {
    this.initGoogleMapsWhenReady();
  }

  private async initGoogleMapsWhenReady(attempts = 0): Promise<void> {
    if (typeof google !== 'undefined' && google.maps?.importLibrary) {
      this.isMapReady.set(true);

      const { PlaceAutocompleteElement } = await google.maps.importLibrary('places') as google.maps.PlacesLibrary;

      const autocomplete = new PlaceAutocompleteElement({
        includedPrimaryTypes: ['restaurant']
      });
      autocomplete.style.width = '100%';

      this.autocompleteContainer.nativeElement.innerHTML = '';
      this.autocompleteContainer.nativeElement.appendChild(autocomplete);

      autocomplete.addEventListener('gmp-select', async (event: any) => {
        const place = event.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location']
        });

        this.ngZone.run(() => {
          if (!place.id || !place.location) return;

          this.center.set({
            lat: place.location.lat(),
            lng: place.location.lng()
          });

          this.selectedPlace.set({
            placeId: place.id,
            name: place.displayName ?? 'Unknown Restaurant',
            address: place.formattedAddress ?? ''
          });

          this.loadSuggestions(place.id);
        });
      });

      return;
    }

    if (attempts < 50) {
      setTimeout(() => this.initGoogleMapsWhenReady(attempts + 1), 100);
    }
  }

  loadSuggestions(placeId: string): void {
    this.http.get<SuggestionItem[]>(`${this.apiUrl}/${placeId}`)
      .subscribe(data => this.suggestions.set(data));
  }

  submitSuggestion(): void {
    const place = this.selectedPlace();
    if (!place || !this.suggestionText.trim()) return;

    const payload = {
      googlePlaceId: place.placeId,
      restaurantName: place.name,
      address: place.address,
      content: this.suggestionText
    };

    this.http.post(this.apiUrl, payload).subscribe(() => {
      this.suggestionText = '';
      this.loadSuggestions(place.placeId);
    });
  }
}
