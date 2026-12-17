import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export type AppMode = 'regular' | 'admin' | 'owner';

export interface ActiveRestaurant {
  id: number;
  googlePlaceId: string;
  name: string;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  businessNote: string | null;
  suggestionCount: number;
}

export interface PlaceInspection {
  id: number | null;
  googlePlaceId: string;
  name: string;
  address: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  businessNote: string | null;
}

export interface SuggestionItem {
  id: number;
  content: string;
  createdAt: string;
  restaurantId: number;
}

@Injectable({ providedIn: 'root' })
export class SuggestionBoxStore {
  private readonly http = inject(HttpClient);
  private readonly apiBase = environment.apiUrl; // e.g. https://suggestionbox-bwwb.onrender.com/api
  private modeBannerTimer?: ReturnType<typeof setTimeout>;
  private statusTimer?: ReturnType<typeof setTimeout>;

  readonly mode = signal<AppMode>('regular');
  readonly activeRestaurants = signal<ActiveRestaurant[]>([]);
  readonly selectedPlace = signal<PlaceInspection | null>(null);
  readonly suggestions = signal<SuggestionItem[]>([]);
  readonly loadingActive = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly modeBanner = signal<string | null>(null);
  readonly statusMessage = signal<string | null>(null);
  readonly busyAction = signal(false);

  // Map markers only render active Austin restaurants
  readonly mapMarkers = computed(() =>
    this.activeRestaurants().filter(
      (r) => r.isActive && r.latitude != null && r.longitude != null
    )
  );

  // Austin directory list below the map
  readonly austinDirectory = computed(() =>
    this.activeRestaurants().filter(
      (r) => r.isActive && (!r.city || r.city.toLowerCase().includes('austin'))
    )
  );

  setMode(nextMode: AppMode): void {
    this.mode.set(nextMode);
    this.errorMessage.set(null);

    const labels: Record<AppMode, string> = {
      regular: 'Regular Mode — Browse & suggest',
      admin: 'Admin Mode — Toggle active spots',
      owner: 'Owner Mode — Business notes & feedback'
    };

    this.modeBanner.set(labels[nextMode]);
    if (this.modeBannerTimer) clearTimeout(this.modeBannerTimer);
    this.modeBannerTimer = setTimeout(() => this.modeBanner.set(null), 1500);
  }

  private flashStatus(message: string): void {
    this.statusMessage.set(message);
    if (this.statusTimer) clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.statusMessage.set(null), 2500);
  }

  async loadActiveAustinRestaurants(): Promise<void> {
    this.loadingActive.set(true);
    this.errorMessage.set(null);
    try {
      const data = await firstValueFrom(
        this.http.get<ActiveRestaurant[]>(`${this.apiBase}/restaurants/active`, {
          params: { city: 'Austin, TX' }
        })
      );
      this.activeRestaurants.set(data);
    } catch {
      this.errorMessage.set('Could not load active Austin businesses.');
    } finally {
      this.loadingActive.set(false);
    }
  }

  async inspectGooglePlace(place: {
    googlePlaceId: string;
    name: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
  }): Promise<void> {
    this.errorMessage.set(null);
    try {
      const status = await firstValueFrom(
        this.http.get<{
          id: number | null;
          googlePlaceId: string;
          name: string | null;
          address: string | null;
          city: string | null;
          latitude: number | null;
          longitude: number | null;
          isActive: boolean;
          businessNote: string | null;
        }>(`${this.apiBase}/restaurants/${encodeURIComponent(place.googlePlaceId)}`)
      );

      this.selectedPlace.set({
        id: status.id,
        googlePlaceId: place.googlePlaceId,
        name: status.name || place.name,
        address: status.address || place.address,
        city: status.city || 'Austin, TX',
        latitude: status.latitude ?? place.latitude,
        longitude: status.longitude ?? place.longitude,
        isActive: status.isActive,
        businessNote: status.businessNote
      });

      await this.loadSuggestions(place.googlePlaceId);
    } catch {
      this.errorMessage.set('Could not check suggestion status for this place.');
    }
  }

  async loadSuggestions(googlePlaceId: string): Promise<void> {
    try {
      const list = await firstValueFrom(
        this.http.get<SuggestionItem[]>(
          `${this.apiBase}/suggestions/${encodeURIComponent(googlePlaceId)}`
        )
      );
      this.suggestions.set(list);
    } catch {
      this.suggestions.set([]);
    }
  }

  async setPlaceActiveStatus(place: PlaceInspection, isActive: boolean): Promise<void> {
    this.errorMessage.set(null);
    try {
      const updated = await firstValueFrom(
        this.http.put<{
          id: number | null;
          googlePlaceId: string;
          name: string | null;
          address: string | null;
          city: string | null;
          latitude: number | null;
          longitude: number | null;
          isActive: boolean;
          businessNote: string | null;
        }>(`${this.apiBase}/restaurants/status`, {
          googlePlaceId: place.googlePlaceId,
          name: place.name,
          address: place.address,
          city: 'Austin, TX',
          latitude: place.latitude,
          longitude: place.longitude,
          isActive
        })
      );

      this.selectedPlace.set({
        ...place,
        id: updated.id,
        isActive: updated.isActive,
        businessNote: updated.businessNote
      });

      await this.loadActiveAustinRestaurants();
    } catch {
      this.errorMessage.set('Could not update active status.');
    }
  }

  async saveBusinessNote(restaurantId: number, businessNote: string | null): Promise<void> {
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(
        this.http.patch<{ businessNote: string | null }>(
          `${this.apiBase}/restaurants/${restaurantId}/note`,
          { businessNote }
        )
      );
      const current = this.selectedPlace();
      if (current && current.id === restaurantId) {
        this.selectedPlace.set({ ...current, businessNote: res.businessNote });
      }
      await this.loadActiveAustinRestaurants();
    } catch {
      this.errorMessage.set('Could not save note from the business.');
    }
  }

  async submitSuggestion(googlePlaceId: string, content: string): Promise<boolean> {
    this.errorMessage.set(null);
    const current = this.selectedPlace();
    const restaurantName =
      current && current.googlePlaceId === googlePlaceId && current.name
        ? current.name
        : googlePlaceId;
    const address =
      current && current.googlePlaceId === googlePlaceId
        ? current.address ?? ''
        : '';

    try {
      await firstValueFrom(
        this.http.post<SuggestionItem>(`${this.apiBase}/suggestions`, {
          googlePlaceId,
          restaurantName,
          address,
          content
        })
      );
      await this.loadSuggestions(googlePlaceId);
      await this.loadActiveAustinRestaurants();
      return true;
    } catch {
      this.errorMessage.set('Could not submit suggestion.');
      return false;
    }
  }
}
