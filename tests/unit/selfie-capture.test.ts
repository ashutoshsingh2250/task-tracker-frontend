import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api/http';
import { selfieErrorMessage } from '../../features/attendance/selfie-capture';

describe('selfie upload errors', () => {
  it('explains when selfie storage is not configured', () => {
    expect(selfieErrorMessage(new ApiError('Unavailable', 503, { type: 'urn:task-tracker:problem:selfie-storage-unavailable' })))
      .toBe('selfieStorageUnavailable');
  });

  it('explains when the browser cannot reach object storage', () => {
    expect(selfieErrorMessage(new TypeError('Failed to fetch'))).toBe('selfieUploadConnectionError');
  });

  it('keeps an actionable generic fallback for other upload failures', () => {
    expect(selfieErrorMessage(new Error('upload failed'))).toBe('selfieUploadError');
  });
});
