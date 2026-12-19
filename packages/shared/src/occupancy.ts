/** Guest occupancy joined onto a room (from EMMA reservation snapshot). */
export type RoomOccupancy = {
  reservationId: string;
  mainGuestName: string | null;
  departureDate: string;
  isDepartureToday: boolean;
  checkOut: boolean;
  stayover: boolean;
  expectedDepartureTime: string | null;
  isArrivalToday: boolean;
  isRestant: boolean;
  /** Restant guest already ≥5 nights in house — thorough restant clean. */
  isExtensiveRestant: boolean;
  /** Calendar nights since arrival (arrival day = 0). */
  nightsInHouse: number;
  ocoDone: boolean;
};

/**
 * One room on the technician's rack (`GET /rooms/rack`): its status and who is in it,
 * nothing else about the booking.
 */
export type RoomRackRow = {
  id: string;
  roomNumber: string;
  floor: number | null;
  /** No "in progress": a room being cleaned still counts as dirty. */
  status: 'DIRTY' | 'CLEAN' | 'INSPECTED' | 'OUT_OF_ORDER';
  /** A guest is checked in and has not checked out. Absent when the viewer may not see guests. */
  occupied?: boolean;
  /** Main guest of each stay in the room; empty when the hotel system has no name. */
  guestNames?: string[];
};
