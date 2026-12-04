export const MIN_BASEMENT_FLOOR = -5;
export const MAX_BUILDING_FLOOR = 100;
export const MIN_ROOM_UNIT_NUMBER = 1;
export const MAX_ROOM_UNIT_NUMBER = 99;

export interface ParsedRoomNumber {
  floor: number;
  unitNumber: number;
  normalized: string;
}

const BASEMENT_ROOM_REGEX = /^B([1-5])(0[1-9]|[1-9]\d)$/;
const GROUND_ROOM_REGEX = /^0(0[1-9]|[1-9]\d)$/;
const UPPER_ROOM_REGEX = /^([1-9]\d{0,2})(0[1-9]|[1-9]\d)$/;

/** Returns the floor prefix used in room numbers (`B1`..`B5`, `0`, `1`..`100`). */
export function formatFloorPrefix(floor: number): string {
  if (!Number.isInteger(floor) || floor < MIN_BASEMENT_FLOOR || floor > MAX_BUILDING_FLOOR) {
    throw new RangeError(
      `Floor must be an integer between ${MIN_BASEMENT_FLOOR} and ${MAX_BUILDING_FLOOR}`,
    );
  }
  if (floor < 0) {
    return `B${Math.abs(floor)}`;
  }
  return String(floor);
}

/** Formats a standardized room ID from floor (`-5..100`) and unit (`1..99`). */
export function formatRoomNumber(floor: number, unitNumber: number): string {
  if (
    !Number.isInteger(unitNumber) ||
    unitNumber < MIN_ROOM_UNIT_NUMBER ||
    unitNumber > MAX_ROOM_UNIT_NUMBER
  ) {
    throw new RangeError(
      `Unit number must be an integer between ${MIN_ROOM_UNIT_NUMBER} and ${MAX_ROOM_UNIT_NUMBER}`,
    );
  }
  return `${formatFloorPrefix(floor)}${String(unitNumber).padStart(2, '0')}`;
}

/** Parses and validates a standardized room number (`001`, `101`, `1001`, `B101`). */
export function parseRoomNumber(roomNumber: string): ParsedRoomNumber | null {
  const normalized = roomNumber.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const basementMatch = BASEMENT_ROOM_REGEX.exec(normalized);
  if (basementMatch) {
    const level = Number(basementMatch[1]);
    const unitNumber = Number(basementMatch[2]);
    return {
      floor: -level,
      unitNumber,
      normalized,
    };
  }

  const groundMatch = GROUND_ROOM_REGEX.exec(normalized);
  if (groundMatch) {
    return {
      floor: 0,
      unitNumber: Number(groundMatch[1]),
      normalized,
    };
  }

  const upperMatch = UPPER_ROOM_REGEX.exec(normalized);
  if (upperMatch) {
    const floor = Number(upperMatch[1]);
    const unitNumber = Number(upperMatch[2]);
    if (floor >= 1 && floor <= MAX_BUILDING_FLOOR) {
      return {
        floor,
        unitNumber,
        normalized,
      };
    }
  }

  return null;
}

/** Checks that a room number strictly matches the expected pattern for `floor`. */
export function isRoomNumberValidForFloor(roomNumber: string, floor: number): boolean {
  const parsed = parseRoomNumber(roomNumber);
  return parsed !== null && parsed.floor === floor;
}

/** Suggests the next available 2-digit unit (`1..99`) on a given floor, or `null` if full. */
export function suggestNextRoomUnit(
  floor: number,
  existingRoomNumbers: Iterable<string>,
): number | null {
  if (!Number.isInteger(floor) || floor < MIN_BASEMENT_FLOOR || floor > MAX_BUILDING_FLOOR) {
    return null;
  }

  const usedUnits = new Set<number>();
  for (const roomNumber of existingRoomNumbers) {
    const parsed = parseRoomNumber(roomNumber);
    if (parsed && parsed.floor === floor) {
      usedUnits.add(parsed.unitNumber);
    }
  }

  if (usedUnits.size === 0) {
    return MIN_ROOM_UNIT_NUMBER;
  }

  const maxUnit = Math.max(...usedUnits);
  if (maxUnit < MAX_ROOM_UNIT_NUMBER) {
    return maxUnit + 1;
  }

  for (let candidate = MIN_ROOM_UNIT_NUMBER; candidate <= MAX_ROOM_UNIT_NUMBER; candidate += 1) {
    if (!usedUnits.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

/** Compact floor badge (`B1`, `G`, `F1`, `F10`) for tables and exports. */
export function formatFloorShortCode(floor: number): string {
  if (floor < 0) {
    return `B${Math.abs(floor)}`;
  }
  if (floor === 0) {
    return 'G';
  }
  return `F${floor}`;
}

/** Localized human-readable floor label across `en`, `am`, and `ti`. */
export function formatFloorDisplayName(floor: number, locale: 'en' | 'am' | 'ti' = 'en'): string {
  if (floor < 0) {
    const level = Math.abs(floor);
    if (locale === 'am' || locale === 'ti') {
      return `ቤዝመንት ${level} (B${level})`;
    }
    return `Basement ${level} (B${level})`;
  }

  if (floor === 0) {
    if (locale === 'am') {
      return 'ምድር ቤት (0)';
    }
    if (locale === 'ti') {
      return 'ምድሪ ቤት (0)';
    }
    return 'Ground (0)';
  }

  if (locale === 'am') {
    return `ወለል ${floor}`;
  }
  if (locale === 'ti') {
    return `ደርቢ ${floor}`;
  }
  return `Floor ${floor}`;
}
