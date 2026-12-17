import { AfterViewInit, Component, ElementRef, NgZone, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { PlaceInspection, SuggestionBoxStore } from './AppModeService/suggestion-box.store';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, GoogleMap, MapMarker],
  styleUrl: './app.css',
  template: `
    <header class="top-bar">
      <h1>Austin Suggestion Box</h1>
      <nav class="mode-switcher" aria-label="App mode">
        <button
          type="button"
          [class.active]="store.mode() === 'regular'"
          (click)="onSelectMode('regular')">
          Regular Mode
        </button>
        <button
          type="button"
          [class.active]="store.mode() === 'admin'"
          (click)="onSelectMode('admin')">
          Admin Mode
        </button>
        <button
          type="button"
          [class.active]="store.mode() === 'owner'"
          (click)="onSelectMode('owner')">
          Owner Mode
        </button>
      </nav>
    </header>

    @if (store.errorMessage(); as err) {
      <p class="error-banner">{{ err }}</p>
    }

    @if (store.modeBanner(); as banner) {
      <div class="mode-toast" role="status" aria-live="polite">
        {{ banner }}
      </div>
    }

    @if (store.loadingActive() || store.busyAction()) {
      <div class="loading-bar" role="status" aria-live="polite">
        <span class="spinner" aria-hidden="true"></span>
        <span>{{ store.loadingActive() ? 'Loading Austin restaurants...' : 'Saving changes...' }}</span>
      </div>
    }

    @if (store.statusMessage(); as okMsg) {
      <p class="status-banner" role="status" aria-live="polite">{{ okMsg }}</p>
    }

    <!-- REGULAR & ADMIN MODES: Map + Search + Selected Place + Austin Directory -->
    @if (store.mode() === 'regular' || store.mode() === 'admin') {
      <section class="search-and-map">
        <div #autocompleteHost style="width: 100%; margin-bottom: 1rem;"></div>

        <!-- Map renders ONLY store.mapMarkers() (places with isActive === true) -->
        <div class="map-panel" data-testid="austin-map">
          @if (isMapReady()) {
            <google-map height="350px" width="100%" [center]="mapCenter()" [zoom]="13">
              @for (pin of store.mapMarkers(); track pin.googlePlaceId) {
                <map-marker
                  [position]="{ lat: pin.latitude!, lng: pin.longitude! }"
                  [title]="pin.name"
                  (mapClick)="selectActiveRestaurant(pin)">
                </map-marker>
              }
            </google-map>
          }

          <p class="map-caption">
            Showing {{ store.mapMarkers().length }} active Austin pin(s) on map
          </p>
          <div class="pin-list">
            @for (pin of store.mapMarkers(); track pin.googlePlaceId) {
              <button
                type="button"
                class="pin-chip"
                (click)="selectActiveRestaurant(pin)">
                {{ pin.name }}
              </button>
            }
          </div>
        </div>
      </section>

      <!-- Selected Place Detail Card -->
      @if (store.selectedPlace(); as place) {
        <section class="place-card">
          <div class="place-header">
            <div>
              <h2>{{ place.name }}</h2>
              <p class="address">{{ place.address }}</p>
            </div>
            <div class="place-header-actions">
    <span class="status-badge" [class.is-on]="place.isActive">
      {{ place.isActive ? 'Accepting Suggestions' : "Isn't accepting suggestions" }}
    </span>
              <button
                type="button"
                class="clear-btn"
                (click)="store.selectedPlace.set(null)">
                Clear Selection
              </button>
            </div>
          </div>

          <!-- Admin Mode Toggle -->
          @if (store.mode() === 'admin') {
            <div class="admin-actions">
              <button
                type="button"
                (click)="store.setPlaceActiveStatus(place, !place.isActive)">
                {{ place.isActive ? 'Turn Off Suggestions' : 'Turn On Suggestions' }}
              </button>
            </div>
          }

          <!-- Regular Mode: Active vs. Not Accepting -->
          @if (store.mode() === 'regular') {
            @if (place.isActive) {
              @if (place.businessNote) {
                <blockquote class="business-note">
                  <strong>Notes from the business:</strong> {{ place.businessNote }}
                </blockquote>
              }

              <form class="suggestion-form" (ngSubmit)="onSubmitSuggestion(place.googlePlaceId)">
                <label for="suggestionInput">Share a suggestion</label>
                <textarea
                  id="suggestionInput"
                  name="suggestionContent"
                  rows="3"
                  [(ngModel)]="newSuggestionText"
                  placeholder="What would make your next visit even better?"
                  required></textarea>
                <button type="submit">Submit Suggestion</button>
              </form>

              <div class="suggestions-feed">
                <h3>Recent Suggestions ({{ store.suggestions().length }})</h3>
                @for (item of store.suggestions(); track item.id) {
                  <article class="suggestion-item">
                    <p>{{ item.content }}</p>
                    <small>{{ item.createdAt }}</small>
                  </article>
                } @empty {
                  <p>No suggestions yet—be the first to share one.</p>
                }
              </div>
            } @else {
              <p class="inactive-notice">
                This spot isn't accepting suggestions right now. Switch to <strong>Admin Mode</strong>
                to turn suggestions on if you want it active on the map.
              </p>
            }
          }
        </section>
      }

      <!-- Austin Directory Below the Map (Only Active Places) -->
      <section class="austin-directory">
        <h2>Active in Austin, TX ({{ store.austinDirectory().length }})</h2>
        @for (spot of store.austinDirectory(); track spot.googlePlaceId) {
          <div class="directory-card" (click)="selectActiveRestaurant(spot)">
            <div class="directory-top">
              <strong>{{ spot.name }}</strong>
              <span>{{ spot.suggestionCount }} suggestion(s)</span>
            </div>
            @if (spot.address) {
              <p class="address">{{ spot.address }}</p>
            }
            @if (spot.businessNote) {
              <p class="note-preview"><strong>Note:</strong> {{ spot.businessNote }}</p>
            }
          </div>
        } @empty {
          <p>No active Austin places yet. Switch to <strong>Admin Mode</strong> to turn a few on.</p>
        }
      </section>
    }

    <!-- OWNER MODE: Pick a restaurant, edit "Notes from the business", read all suggestions -->
    @if (store.mode() === 'owner') {
      <section class="owner-console">
        <h2>Owner Mode</h2>
        <label for="ownerPlaceSelect">Select your restaurant</label>
        <select
          id="ownerPlaceSelect"
          [ngModel]="selectedOwnerPlaceId()"
          (ngModelChange)="onOwnerSelectPlace($event)">
          <option [ngValue]="null">Choose an active restaurant...</option>
          @for (spot of store.activeRestaurants(); track spot.googlePlaceId) {
            <option [ngValue]="spot.googlePlaceId">{{ spot.name }}</option>
          }
        </select>

        @if (store.selectedPlace(); as ownerPlace) {
          @if (ownerPlace.id !== null) {
            <div class="owner-note-box">
              <label for="businessNoteInput">Notes from the business (prompt for guests)</label>
              <textarea
                id="businessNoteInput"
                rows="3"
                [(ngModel)]="draftBusinessNote"
                placeholder="e.g., Let us know how patio seating, parking, or service speed was today."></textarea>
              <button type="button" (click)="onSaveNote(ownerPlace.id)">
                Save Business Note
              </button>
            </div>
          }

          <div class="owner-suggestions-list">
            <h3>All Suggestions for {{ ownerPlace.name }} ({{ store.suggestions().length }})</h3>
            @for (item of store.suggestions(); track item.id) {
              <article class="suggestion-item">
                <p>{{ item.content }}</p>
                <small>{{ item.createdAt }}</small>
              </article>
            } @empty {
              <p>No suggestions received for this location yet.</p>
            }
          </div>
        }
      </section>
    }
  `
})
export class App implements OnInit, AfterViewInit {
  @ViewChild('autocompleteHost') autocompleteHost?: ElementRef<HTMLDivElement>;

  readonly store = inject(SuggestionBoxStore);
  private readonly ngZone = inject(NgZone);

  readonly isMapReady = signal(false);
  readonly mapCenter = signal<google.maps.LatLngLiteral>({ lat: 30.2672, lng: -97.7431 });
  readonly selectedOwnerPlaceId = signal<string | null>(null);

  newSuggestionText = '';
  draftBusinessNote = '';

  ngOnInit(): void {
    void this.store.loadActiveAustinRestaurants();
  }

  ngAfterViewInit(): void {
    void this.initGoogleMapsWhenReady();
  }

  onSelectMode(nextMode: 'regular' | 'admin' | 'owner'): void {
    this.store.setMode(nextMode);
    if (nextMode === 'regular' || nextMode === 'admin') {
      setTimeout(() => void this.initGoogleMapsWhenReady(), 0);
    }
  }

  private async initGoogleMapsWhenReady(attempts = 0): Promise<void> {
    if (!this.autocompleteHost?.nativeElement) {
      if (attempts < 50) {
        setTimeout(() => void this.initGoogleMapsWhenReady(attempts + 1), 100);
      }
      return;
    }

    if (typeof google !== 'undefined' && google.maps?.importLibrary) {
      this.isMapReady.set(true);

      const { PlaceAutocompleteElement } = await google.maps.importLibrary('places') as google.maps.PlacesLibrary;
      const autocomplete = new PlaceAutocompleteElement({
        includedPrimaryTypes: ['restaurant']
      });
      autocomplete.style.width = '100%';

      this.autocompleteHost.nativeElement.innerHTML = '';
      this.autocompleteHost.nativeElement.appendChild(autocomplete);

      autocomplete.addEventListener('gmp-select', async (event: any) => {
        const place = event.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location']
        });

        this.ngZone.run(() => {
          if (!place.id) return;
          const lat = place.location ? place.location.lat() : null;
          const lng = place.location ? place.location.lng() : null;
          if (lat != null && lng != null) {
            this.mapCenter.set({ lat, lng });
          }

          void this.onPlaceSelectedFromSearch({
            googlePlaceId: place.id,
            name: place.displayName ?? 'Unknown Restaurant',
            address: place.formattedAddress ?? '',
            latitude: lat,
            longitude: lng
          });
        });
      });

      return;
    }

    if (attempts < 50) {
      setTimeout(() => void this.initGoogleMapsWhenReady(attempts + 1), 100);
    }
  }

  async selectActiveRestaurant(spot: {
    googlePlaceId: string;
    name: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
  }): Promise<void> {
    if (spot.latitude != null && spot.longitude != null) {
      this.mapCenter.set({ lat: spot.latitude, lng: spot.longitude });
    }
    await this.store.inspectGooglePlace({
      googlePlaceId: spot.googlePlaceId,
      name: spot.name,
      address: spot.address ?? '',
      latitude: spot.latitude,
      longitude: spot.longitude
    });
    this.draftBusinessNote = this.store.selectedPlace()?.businessNote ?? '';
  }

  async onPlaceSelectedFromSearch(place: {
    googlePlaceId: string;
    name: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
  }): Promise<void> {
    await this.store.inspectGooglePlace(place);
    this.draftBusinessNote = this.store.selectedPlace()?.businessNote ?? '';
  }

  async onOwnerSelectPlace(googlePlaceId: string | null): Promise<void> {
    this.selectedOwnerPlaceId.set(googlePlaceId);
    if (!googlePlaceId) return;

    const match = this.store.activeRestaurants().find((r) => r.googlePlaceId === googlePlaceId);
    await this.store.inspectGooglePlace({
      googlePlaceId,
      name: match?.name ?? '',
      address: match?.address ?? '',
      latitude: match?.latitude ?? null,
      longitude: match?.longitude ?? null
    });
    this.draftBusinessNote = this.store.selectedPlace()?.businessNote ?? '';
  }

  async onSaveNote(restaurantId: number): Promise<void> {
    await this.store.saveBusinessNote(restaurantId, this.draftBusinessNote);
  }

  async onSubmitSuggestion(googlePlaceId: string): Promise<void> {
    const trimmed = this.newSuggestionText.trim();
    if (!trimmed) return;
    const ok = await this.store.submitSuggestion(googlePlaceId, trimmed);
    if (ok) {
      this.newSuggestionText = '';
    }
  }
}
