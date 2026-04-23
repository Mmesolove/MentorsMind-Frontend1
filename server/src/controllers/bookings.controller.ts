import { Request, Response } from 'express';
import { ResponseUtil } from '../utils/response.utils.js';
import { z } from 'zod';

// Validation schemas
const createBookingSchema = z.object({
  mentorId: z.string().min(1, 'Mentor ID is required'),
  sessionType: z.enum(['1:1', 'group', 'workshop'], {
    errorMap: () => ({ message: 'Session type must be 1:1, group, or workshop' })
  }),
  duration: z.number().min(15, 'Duration must be at least 15 minutes').max(480, 'Duration cannot exceed 8 hours'),
  notes: z.string().max(1000, 'Notes cannot exceed 1000 characters').optional().default(''),
  slotStart: z.string().datetime('Invalid start time format'),
  slotEnd: z.string().datetime('Invalid end time format'),
  timezone: z.string().min(1, 'Timezone is required'),
  totalAmount: z.number().min(0, 'Total amount must be positive'),
  currency: z.enum(['XLM', 'USDC', 'PYUSD'], {
    errorMap: () => ({ message: 'Currency must be XLM, USDC, or PYUSD' })
  }),
  paymentTransactionHash: z.string().optional(),
});

const bookingIdSchema = z.object({
  id: z.string().min(1, 'Booking ID is required'),
});

// In-memory storage (replace with database in production)
const bookings = new Map<string, any>();

export class BookingsController {
  /**
   * Create a new booking
   * @route POST /bookings
   */
  static async createBooking(req: Request, res: Response): Promise<Response> {
    try {
      // Validate request body
      const validatedData = createBookingSchema.parse(req.body);
      
      // Validate slot timing
      const startTime = new Date(validatedData.slotStart);
      const endTime = new Date(validatedData.slotEnd);
      const durationMs = endTime.getTime() - startTime.getTime();
      const expectedDurationMs = validatedData.duration * 60 * 1000;
      
      if (durationMs !== expectedDurationMs) {
        return ResponseUtil.badRequest(res, 'Slot duration does not match specified duration');
      }
      
      // Check if slot is in the future
      if (startTime <= new Date()) {
        return ResponseUtil.badRequest(res, 'Booking slot must be in the future');
      }
      
      // Generate booking ID
      const bookingId = `booking_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Create booking object
      const booking = {
        id: bookingId,
        mentorId: validatedData.mentorId,
        learnerId: (req as any).user?.id || 'temp_learner', // TODO: Get from auth middleware
        sessionType: validatedData.sessionType,
        duration: validatedData.duration,
        notes: validatedData.notes,
        scheduledAt: validatedData.slotStart,
        slotEnd: validatedData.slotEnd,
        timezone: validatedData.timezone,
        status: 'pending' as const,
        price: validatedData.totalAmount,
        asset: validatedData.currency,
        paymentTransactionHash: validatedData.paymentTransactionHash,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      
      // Store booking
      bookings.set(bookingId, booking);
      
      // Return success response
      return ResponseUtil.created(res, {
        id: bookingId,
        status: 'pending',
        scheduledAt: booking.scheduledAt,
        mentorId: booking.mentorId,
        sessionType: booking.sessionType,
        duration: booking.duration,
        price: booking.price,
        asset: booking.asset,
      });
      
    } catch (error: unknown) {
      if (error instanceof z.ZodError) {
        const validationErrors = error.errors.map((err: any) => ({
          field: err.path.join('.'),
          message: err.message,
          value: err.code,
        }));
        
        return ResponseUtil.validationError(res, validationErrors);
      }
      
      // eslint-disable-next-line no-console
      console.error('Booking creation error:', error);
      return ResponseUtil.internalError(res, 'Failed to create booking', error as Error);
    }
  }
  /**
   * Get booking by ID
   * @route GET /bookings/:id
   */
  static async getBooking(req: Request, res: Response): Promise<Response> {
    try {
      const { id } = bookingIdSchema.parse(req.params);
      
      const booking = bookings.get(id);
      if (!booking) {
        return ResponseUtil.notFound(res, 'Booking not found');
      }
      
      return ResponseUtil.success(res, booking);
      
    } catch (error: unknown) {
      if (error instanceof z.ZodError) {
        const validationErrors = error.errors.map((err: any) => ({
          field: err.path.join('.'),
          message: err.message,
          value: err.code,
        }));
        
        return ResponseUtil.validationError(res, validationErrors);
      }
      
      // eslint-disable-next-line no-console
      console.error('Get booking error:', error);
      return ResponseUtil.internalError(res, 'Failed to retrieve booking', error as Error);
    }
  }

  /**
   * List all bookings for the authenticated user
   * @route GET /bookings
   */
  static async listBookings(req: Request, res: Response): Promise<Response> {
    try {
      // TODO: Filter by authenticated user when auth middleware is implemented
      const userBookings = Array.from(bookings.values());
      
      return ResponseUtil.success(res, userBookings);
      
    } catch (error: unknown) {
      // eslint-disable-next-line no-console
      console.error('List bookings error:', error);
      return ResponseUtil.internalError(res, 'Failed to retrieve bookings', error as Error);
    }
  }

  /**
   * Cancel a booking
   * @route DELETE /bookings/:id
   */
  static async cancelBooking(req: Request, res: Response): Promise<Response> {
    try {
      const { id } = bookingIdSchema.parse(req.params);
      
      const booking = bookings.get(id);
      if (!booking) {
        return ResponseUtil.notFound(res, 'Booking not found');
      }
      
      // Check if booking can be cancelled
      if (booking.status === 'completed' || booking.status === 'cancelled') {
        return ResponseUtil.badRequest(res, `Cannot cancel booking with status: ${booking.status}`);
      }
      
      // Update booking status
      booking.status = 'cancelled';
      booking.updatedAt = new Date().toISOString();
      booking.cancelledAt = new Date().toISOString();
      
      bookings.set(id, booking);
      
      return ResponseUtil.success(res, booking);
      
    } catch (error: unknown) {
      if (error instanceof z.ZodError) {
        const validationErrors = error.errors.map((err: any) => ({
          field: err.path.join('.'),
          message: err.message,
          value: err.code,
        }));
        
        return ResponseUtil.validationError(res, validationErrors);
      }
      
      // eslint-disable-next-line no-console
      console.error('Cancel booking error:', error);
      return ResponseUtil.internalError(res, 'Failed to cancel booking', error as Error);
    }
  }

  /**
   * Complete a booking
   * @route POST /bookings/:id/complete
   */
  static async completeBooking(req: Request, res: Response): Promise<Response> {
    try {
      const { id } = bookingIdSchema.parse(req.params);
      
      const booking = bookings.get(id);
      if (!booking) {
        return ResponseUtil.notFound(res, 'Booking not found');
      }
      
      // Check if booking can be completed
      if (booking.status !== 'confirmed') {
        return ResponseUtil.badRequest(res, `Cannot complete booking with status: ${booking.status}`);
      }
      
      // Update booking status
      booking.status = 'completed';
      booking.updatedAt = new Date().toISOString();
      booking.completedAt = new Date().toISOString();
      
      bookings.set(id, booking);
      
      return ResponseUtil.success(res, booking);
      
    } catch (error: unknown) {
      if (error instanceof z.ZodError) {
        const validationErrors = error.errors.map((err: any) => ({
          field: err.path.join('.'),
          message: err.message,
          value: err.code,
        }));
        
        return ResponseUtil.validationError(res, validationErrors);
      }
      
      // eslint-disable-next-line no-console
      console.error('Complete booking error:', error);
      return ResponseUtil.internalError(res, 'Failed to complete booking', error as Error);
    }
  }
}