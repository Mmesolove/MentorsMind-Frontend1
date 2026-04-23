import { Router } from 'express';
import { BookingsController } from '../controllers/bookings.controller.js';

const router = Router();

/**
 * @route   POST /bookings
 * @desc    Create a new booking
 * @access  Private (requires authentication)
 */
router.post('/', BookingsController.createBooking);

/**
 * @route   GET /bookings
 * @desc    Get all bookings for the authenticated user
 * @access  Private (requires authentication)
 */
router.get('/', BookingsController.listBookings);

/**
 * @route   GET /bookings/:id
 * @desc    Get booking by ID
 * @access  Private (requires authentication)
 */
router.get('/:id', BookingsController.getBooking);

/**
 * @route   DELETE /bookings/:id
 * @desc    Cancel a booking
 * @access  Private (requires authentication)
 */
router.delete('/:id', BookingsController.cancelBooking);

/**
 * @route   POST /bookings/:id/complete
 * @desc    Mark a booking as completed
 * @access  Private (requires authentication)
 */
router.post('/:id/complete', BookingsController.completeBooking);

export default router;