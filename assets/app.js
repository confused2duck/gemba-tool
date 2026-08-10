/**
 * Gemba Concepts — Multi-Customer Operations Leakage Calculator
 * UI wiring: step navigation, validation, calculation submission,
 * result rendering, lead capture, analytics.
 *
 * Depends on assets/calculator.js (window.GembaLeakage).
 */

(function () {
  'use strict';

  const {
    calculateLeakage,
    formatNumber,
  } = window.GembaLeakage;

  // ------------------------------------------------------------------
  // Analytics — send events via dataLayer if present, otherwise console.
  // No PII is included.
  // ------------------------------------------------------------------
  const ANALYTICS_EVENTS = new Set([
    'calculator_started',
    'step_one_completed',
    'calculator_completed',
    'report_requested',
    'workflow_cta_clicked',
  ]);

  function track(eventName, payload) {
    if (!eventName) return;
    const safe = Object.assign({ event: eventName, ts: Date.now() }, payload || {});
    // Strip any accidental identifying keys defensively.
    delete safe.email;
    delete safe.name;
    delete safe.phone;

    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push(safe);
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, safe);
    }
    if (window.console && console.debug) {
      console.debug('[analytics]', safe);
    }
  }

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    initYear();
    initSteppers();
    initStepNavigation();
    initFormSubmission();
    initResultActions();
    initLeadForm();
    initCtaTracking();

    // Track calculator_started when user focuses any input in the form
    const form = document.getElementById('leakage-form');
    let started = false;
    form.addEventListener('focusin', function () {
      if (started) return;
      started = true;
      track('calculator_started');
    }, true);
  });

  function initYear() {
    const yearEl = document.querySelector('[data-year]');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  }

  // ------------------------------------------------------------------
  // Number input steppers
  // ------------------------------------------------------------------
  function initSteppers() {
    document.querySelectorAll('.number-input').forEach(function (wrap) {
      const input = wrap.querySelector('input[type="number"]');
      const decBtn = wrap.querySelector('[data-step-btn="down"]');
      const incBtn = wrap.querySelector('[data-step-btn="up"]');
      if (!input || !decBtn || !incBtn) return;

      const min = input.min !== '' ? Number(input.min) : -Infinity;
      const max = input.max !== '' ? Number(input.max) :  Infinity;
      const step = input.step ? Number(input.step) : 1;

      function setVal(v) {
        let next = Math.max(min, Math.min(max, v));
        if (Number.isNaN(next)) next = min === -Infinity ? 0 : min;
        input.value = String(next);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }

      decBtn.addEventListener('click', function () { setVal((Number(input.value) || 0) - step); });
      incBtn.addEventListener('click', function () { setVal((Number(input.value) || 0) + step); });

      // Clear validation on input
      input.addEventListener('input', function () {
        const field = input.closest('.field');
        if (!field) return;
        if (Number(input.value) < 0) input.value = '0';
        field.classList.remove('has-error');
        const err = field.querySelector('.field-error');
        if (err) err.textContent = '';
      });
    });
  }

  // ------------------------------------------------------------------
  // Step navigation (multi-step form)
  // ------------------------------------------------------------------
  function initStepNavigation() {
    const form = document.getElementById('leakage-form');
    const steps = form.querySelectorAll('.step');
    const progressSteps = document.querySelectorAll('.progress-step');

    function showStep(idx) {
      steps.forEach(function (s, i) {
        const active = i === idx;
        s.classList.toggle('is-active', active);
        if (active) s.removeAttribute('hidden'); else s.setAttribute('hidden', '');
      });
      progressSteps.forEach(function (p, i) {
        p.classList.toggle('is-active', i === idx);
        p.classList.toggle('is-complete', i < idx);
      });
      // Move focus to first heading / input of the active step
      const focusTarget = steps[idx].querySelector('input, button');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
      steps[idx].scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    form.addEventListener('click', function (e) {
      const action = e.target.getAttribute && e.target.getAttribute('data-action');
      if (!action) return;
      if (action === 'next') {
        const step1 = form.querySelector('.step[data-step="1"]');
        if (validateStep(step1)) {
          track('step_one_completed');
          showStep(1);
        }
      } else if (action === 'back') {
        showStep(0);
      }
    });

    // Enter to continue on Step 1
    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      const activeStep = form.querySelector('.step.is-active');
      if (!activeStep) return;
      const target = e.target;
      if (target.tagName === 'INPUT' && activeStep.getAttribute('data-step') === '1') {
        e.preventDefault();
        const next = form.querySelector('[data-action="next"]');
        if (next) next.click();
      }
    });

    // Expose for other handlers
    form._showStep = showStep;
  }

  function validateStep(stepEl) {
    let ok = true;
    stepEl.querySelectorAll('.field').forEach(function (field) {
      const input = field.querySelector('input');
      if (!input || !input.required) return;
      const val = input.value.trim();
      const err = field.querySelector('.field-error');
      field.classList.remove('has-error');
      if (err) err.textContent = '';

      if (val === '') {
        field.classList.add('has-error');
        if (err) err.textContent = 'Please enter a value.';
        ok = false;
      } else if (input.type === 'number') {
        const num = Number(val);
        if (Number.isNaN(num)) {
          field.classList.add('has-error');
          if (err) err.textContent = 'Enter a number.';
          ok = false;
        } else if (num < 0) {
          field.classList.add('has-error');
          if (err) err.textContent = 'Value cannot be negative.';
          ok = false;
        } else if (input.min !== '' && num < Number(input.min)) {
          field.classList.add('has-error');
          if (err) err.textContent = 'Minimum is ' + input.min + '.';
          ok = false;
        }
      } else if (input.type === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          field.classList.add('has-error');
          if (err) err.textContent = 'Enter a valid email.';
          ok = false;
        }
      }
    });
    if (!ok) {
      const firstErr = stepEl.querySelector('.field.has-error input');
      if (firstErr) firstErr.focus();
    }
    return ok;
  }

  // ------------------------------------------------------------------
  // Form submission → loading → result
  // ------------------------------------------------------------------
  function initFormSubmission() {
    const form = document.getElementById('leakage-form');
    const loading = form.querySelector('[data-loading]');
    const result = document.getElementById('result');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const step2 = form.querySelector('.step[data-step="2"]');
      if (!validateStep(step2)) return;

      // Collect data
      const data = collectFormData(form);

      // Loading state
      form.querySelectorAll('.step').forEach(function (s) {
        s.classList.remove('is-active');
        s.setAttribute('hidden', '');
      });
      loading.hidden = false;

      const delay = 700; // 600–900ms
      window.setTimeout(function () {
        loading.hidden = true;
        form.hidden = true;
        const output = calculateLeakage(data);
        renderResult(output);
        result.hidden = false;

        // Mark all progress steps complete + last as active
        const progressSteps = document.querySelectorAll('.progress-step');
        progressSteps.forEach(function (p, i) {
          p.classList.remove('is-active', 'is-complete');
          if (i < progressSteps.length - 1) p.classList.add('is-complete');
        });
        progressSteps[progressSteps.length - 1].classList.add('is-active');

        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
        // Do NOT include user-identifying values; only aggregate score band.
        track('calculator_completed', { score_band: output.classification.band });
      }, delay);
    });
  }

  function collectFormData(form) {
    const inputs = form.querySelectorAll('input[type="number"]');
    const out = {};
    inputs.forEach(function (i) { out[i.name] = i.value; });
    return out;
  }

  // ------------------------------------------------------------------
  // Render result
  // ------------------------------------------------------------------
  function renderResult(output) {
    const map = {
      monthlyOrders:              output.inputs.monthlyOrders,
      activeCustomers:            output.inputs.activeCustomers,
      customerCoordinationHours:  output.hours.customerCoordinationHours,
      duplicateEntryHours:        output.hours.duplicateEntryHours,
      orderStatusHours:           output.hours.orderStatusHours,
      peopleDays:                 output.peopleDays,
      score:                      output.score,
      classificationTitle:        output.classification.title,
      classificationDesc:         output.classification.description,
    };

    Object.keys(map).forEach(function (k) {
      const el = document.querySelector('[data-result="' + k + '"]');
      if (!el) return;
      const v = map[k];
      if (typeof v === 'number') el.textContent = formatNumber(v);
      else el.textContent = v == null ? '' : String(v);
    });

    // Gauge marker
    const marker = document.querySelector('[data-gauge-marker]');
    if (marker) marker.style.left = Math.max(0, Math.min(100, output.score)) + '%';

    // Band styling
    const classification = document.querySelector('[data-classification]');
    if (classification) classification.setAttribute('data-band', output.classification.band);
    const scorePanel = document.querySelector('.score-panel');
    if (scorePanel) scorePanel.setAttribute('data-band', output.classification.band);
  }

  // ------------------------------------------------------------------
  // Result actions: recalculate, print, request report
  // ------------------------------------------------------------------
  function initResultActions() {
    const result = document.getElementById('result');
    const form = document.getElementById('leakage-form');
    if (!result) return;

    result.addEventListener('click', function (e) {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const action = t.getAttribute('data-action');
      if (!action) return;

      if (action === 'recalculate') {
        result.hidden = true;
        form.hidden = false;
        const leadWrap = document.getElementById('report-form');
        if (leadWrap) {
          leadWrap.hidden = true;
          const leadForm = leadWrap.querySelector('#lead-form');
          const leadSuccess = leadWrap.querySelector('.lead-success');
          if (leadForm) leadForm.hidden = false;
          if (leadSuccess) leadSuccess.hidden = true;
        }
        // Show step 1
        const steps = form.querySelectorAll('.step');
        steps.forEach(function (s, i) {
          s.classList.toggle('is-active', i === 0);
          if (i === 0) s.removeAttribute('hidden'); else s.setAttribute('hidden', '');
        });
        const progressSteps = document.querySelectorAll('.progress-step');
        progressSteps.forEach(function (p, i) {
          p.classList.remove('is-complete');
          p.classList.toggle('is-active', i === 0);
        });
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      if (action === 'print') {
        window.print();
      }

      if (action === 'request-report') {
        const leadWrap = document.getElementById('report-form');
        if (!leadWrap) return;
        leadWrap.hidden = false;
        leadWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const firstInput = leadWrap.querySelector('input');
        if (firstInput) firstInput.focus();
        track('report_requested');
      }
    });
  }

  // ------------------------------------------------------------------
  // Lead capture form
  // ------------------------------------------------------------------
  function initLeadForm() {
    const wrap = document.getElementById('report-form');
    if (!wrap) return;
    const form = wrap.querySelector('#lead-form');
    const success = wrap.querySelector('.lead-success');

    form.addEventListener('click', function (e) {
      const t = e.target;
      if (t && t.getAttribute && t.getAttribute('data-action') === 'cancel-report') {
        wrap.hidden = true;
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validateStep(form)) return;
      // We do NOT actually transmit — this is a marketing-page front-end.
      // Integrators can wire a fetch() to their CRM here.
      form.hidden = true;
      if (success) success.hidden = false;
      // Analytics: no PII, only that a request was submitted.
      track('report_submitted');
    });
  }

  // ------------------------------------------------------------------
  // Final CTA tracking
  // ------------------------------------------------------------------
  function initCtaTracking() {
    document.querySelectorAll('[data-event]').forEach(function (el) {
      el.addEventListener('click', function () {
        const evt = el.getAttribute('data-event');
        if (evt && ANALYTICS_EVENTS.has(evt)) {
          track(evt);
        } else if (evt) {
          track(evt);
        }
      });
    });
  }
})();
