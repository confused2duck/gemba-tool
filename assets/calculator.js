/**
 * Gemba Concepts — Multi-Customer Operations Leakage Calculator
 * Pure calculation logic. No DOM access. Safe to unit-test in isolation.
 *
 * Score thresholds and weights are exported so they can be edited in one place.
 */

(function (root) {
  'use strict';

  const DUPLICATE_MINUTES_PER_REPEAT = 3;
  const HOURS_PER_PEOPLE_DAY = 8;

  const SCORE_WEIGHTS = Object.freeze({
    channelFragmentation: 0.10,
    statusUpdate:         0.15,
    peopleDependency:     0.10,
    timePerUpdate:        0.10,
    revisionRate:         0.10,
    dispatchFollowUp:     0.15,
    duplicateEntry:       0.15,
    delayedDispatch:      0.15,
  });

  const CLASSIFICATIONS = Object.freeze([
    {
      band: 'controlled',
      min: 0,   max: 25,
      title: 'Controlled',
      description:
        'Customer workflows are largely standardised. Coordination still exists, but it is not heavily dependent on repeated follow-ups.',
    },
    {
      band: 'fragmented',
      min: 26,  max: 50,
      title: 'Fragmented',
      description:
        'Manual coordination is creating avoidable work across order intake, revisions and customer updates.',
    },
    {
      band: 'reactive',
      min: 51,  max: 75,
      title: 'Reactive',
      description:
        'Customer-specific processes are consuming significant operational capacity. Your team is spending time finding and communicating information that should already be visible.',
    },
    {
      band: 'high-risk',
      min: 76,  max: 100,
      title: 'High-risk',
      description:
        'The operation is functioning through follow-ups rather than shared system visibility. Delays and errors are likely to increase as order volume grows.',
    },
  ]);

  /** Clamp any value between 0 and 100. */
  function clamp(n) {
    if (Number.isNaN(n) || !Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, n));
  }

  /** Guard against division-by-zero for order-normalised ratios. */
  function safeDivide(numerator, denominator) {
    const d = Math.max(denominator, 1);
    return numerator / d;
  }

  /** Coerce user input to a non-negative number. */
  function n(value) {
    const num = Number(value);
    if (Number.isNaN(num) || num < 0) return 0;
    return num;
  }

  /**
   * Main calculation.
   * @param {Object} input see field ids in index.html
   * @returns {Object} rounded and raw values
   */
  function calculateLeakage(input) {
    const activeCustomers            = n(input.activeCustomers);
    const monthlyOrders              = n(input.monthlyOrders);
    const orderChannels              = n(input.orderChannels);
    const updatesPerOrder            = n(input.updatesPerOrder);
    const peopleUpdatingCustomers    = n(input.peopleUpdatingCustomers);
    const minutesPerUpdate           = n(input.minutesPerUpdate);
    const monthlyOrderRevisions      = n(input.monthlyOrderRevisions);
    const monthlyDispatchFollowUps   = n(input.monthlyDispatchFollowUps);
    const duplicateEntriesPerOrder   = n(input.duplicateEntriesPerOrder);
    const monthlyDelayedDispatches   = n(input.monthlyDelayedDispatches);

    // Hours
    const orderStatusHours =
      (monthlyOrders * updatesPerOrder * minutesPerUpdate) / 60;

    const customerCoordinationHours =
      ((monthlyOrderRevisions + monthlyDispatchFollowUps) * minutesPerUpdate) / 60;

    const duplicateEntryHours =
      (monthlyOrders * duplicateEntriesPerOrder * DUPLICATE_MINUTES_PER_REPEAT) / 60;

    const totalLeakageHours =
      orderStatusHours + customerCoordinationHours + duplicateEntryHours;

    const peopleDays = totalLeakageHours / HOURS_PER_PEOPLE_DAY;

    // Score indicators
    const channelFragmentationScore = clamp(((orderChannels - 1) / 4) * 100);
    const statusUpdateScore         = clamp((updatesPerOrder / 4) * 100);
    const peopleDependencyScore     = clamp(((peopleUpdatingCustomers - 1) / 4) * 100);
    const timePerUpdateScore        = clamp(((minutesPerUpdate - 2) / 13) * 100);
    const revisionRateScore         = clamp((safeDivide(monthlyOrderRevisions, monthlyOrders) / 0.25) * 100);
    const dispatchFollowUpScore     = clamp((safeDivide(monthlyDispatchFollowUps, monthlyOrders) / 1) * 100);
    const duplicateEntryScore       = clamp((duplicateEntriesPerOrder / 3) * 100);
    const delayedDispatchScore      = clamp((safeDivide(monthlyDelayedDispatches, monthlyOrders) / 0.10) * 100);

    const rawScore =
      channelFragmentationScore * SCORE_WEIGHTS.channelFragmentation +
      statusUpdateScore         * SCORE_WEIGHTS.statusUpdate +
      peopleDependencyScore     * SCORE_WEIGHTS.peopleDependency +
      timePerUpdateScore        * SCORE_WEIGHTS.timePerUpdate +
      revisionRateScore         * SCORE_WEIGHTS.revisionRate +
      dispatchFollowUpScore     * SCORE_WEIGHTS.dispatchFollowUp +
      duplicateEntryScore       * SCORE_WEIGHTS.duplicateEntry +
      delayedDispatchScore      * SCORE_WEIGHTS.delayedDispatch;

    const score = Math.round(clamp(rawScore));
    const classification = classify(score);

    return {
      inputs: {
        activeCustomers, monthlyOrders, orderChannels, updatesPerOrder,
        peopleUpdatingCustomers, minutesPerUpdate, monthlyOrderRevisions,
        monthlyDispatchFollowUps, duplicateEntriesPerOrder, monthlyDelayedDispatches,
      },
      hours: {
        orderStatusHours: Math.round(orderStatusHours),
        customerCoordinationHours: Math.round(customerCoordinationHours),
        duplicateEntryHours: Math.round(duplicateEntryHours),
        totalLeakageHours: Math.round(totalLeakageHours),
      },
      peopleDays: Math.round(peopleDays),
      indicators: {
        channelFragmentationScore: Math.round(channelFragmentationScore),
        statusUpdateScore:         Math.round(statusUpdateScore),
        peopleDependencyScore:     Math.round(peopleDependencyScore),
        timePerUpdateScore:        Math.round(timePerUpdateScore),
        revisionRateScore:         Math.round(revisionRateScore),
        dispatchFollowUpScore:     Math.round(dispatchFollowUpScore),
        duplicateEntryScore:       Math.round(duplicateEntryScore),
        delayedDispatchScore:      Math.round(delayedDispatchScore),
      },
      score,
      classification,
    };
  }

  function classify(score) {
    const match = CLASSIFICATIONS.find((c) => score >= c.min && score <= c.max);
    return match || CLASSIFICATIONS[0];
  }

  /** Format a whole number with thousands separators. */
  function formatNumber(v) {
    const rounded = Math.round(Number(v) || 0);
    return rounded.toLocaleString('en-US');
  }

  root.GembaLeakage = {
    calculateLeakage,
    classify,
    clamp,
    formatNumber,
    CONSTANTS: {
      DUPLICATE_MINUTES_PER_REPEAT,
      HOURS_PER_PEOPLE_DAY,
      SCORE_WEIGHTS,
      CLASSIFICATIONS,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
