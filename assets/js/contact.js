/* ============================================================================
   FLOW STATE — contact.js   (business version of the site)
   Runs the Contact page (contact.html). The page has TWO forms, and a switch
   that chooses which one is shown:
     1. For businesses   — name, company, work email, message
     2. For job seekers  — name, email, question
   This file checks the boxes, sends the message to Google Apps Script and
   shows the "Message sent" confirmation.
   You should not need to edit this file.

   HOW YOU TELL THE TWO FORMS APART
   Google only knows one kind of message, with three boxes (name, email,
   message). So both forms are sent the same way, and the first line of the
   message you receive says which form it came from:
       Form: For businesses
       Company: Acme Ltd
   or
       Form: For job seekers
   Nothing in Google had to change.

   OPENING THE PAGE ON ONE FORM
   A link that ends in #careers (contact.html#careers) opens the page with the
   job seekers' form already chosen. A link that ends in #business, or in
   nothing at all, shows the business form.
   ========================================================================== */
(function () {
  'use strict';

  var FS = window.FlowState;
  var formsArea = document.getElementById('contact-forms');
  var businessForm = document.getElementById('contact-form');
  var careersForm = document.getElementById('careers-contact-form');
  if (!FS || !formsArea || !businessForm || !careersForm) { return; }

  var successPanel = document.getElementById('contact-success');
  var notConnectedBox = document.getElementById('form-not-connected');

  // Tell the site owner straight away if the forms have not been connected yet
  if (!FS.isFormConnected()) {
    notConnectedBox.textContent = FS.messages.notConnected;
    notConnectedBox.hidden = false;
  }

  /* ---------- 1. The switch between the two forms ---------- */
  var switchButtons = document.querySelectorAll('input[name="contactType"]');

  // Which form does the page address ask for? ('' = it does not say)
  function typeInAddress() {
    if (window.location.hash === '#careers') { return 'careers'; }
    if (window.location.hash === '#business') { return 'business'; }
    return '';
  }

  // Which side of the switch is chosen right now?
  function typeOnSwitch() {
    for (var i = 0; i < switchButtons.length; i++) {
      if (switchButtons[i].checked) { return switchButtons[i].value; }
    }
    return 'business';
  }

  function showForm(type) {
    var careers = (type === 'careers');
    businessForm.hidden = careers;
    careersForm.hidden = !careers;
    for (var i = 0; i < switchButtons.length; i++) {
      switchButtons[i].checked = (switchButtons[i].value === (careers ? 'careers' : 'business'));
    }
  }

  for (var s = 0; s < switchButtons.length; s++) {
    switchButtons[s].addEventListener('change', function () {
      showForm(typeOnSwitch());
    });
  }

  // The address changed while the page was open (for example a link to #careers was clicked)
  window.addEventListener('hashchange', function () {
    var type = typeInAddress();
    if (type) { showForm(type); }
  });

  // When the page is shown (also when the visitor comes back with the Back button)
  window.addEventListener('pageshow', function () {
    showForm(typeInAddress() || typeOnSwitch());
  });

  showForm(typeInAddress() || typeOnSwitch());

  /* ---------- 2. The "Message sent" confirmation (shared by both forms) ---------- */
  function showSuccess(name) {
    formsArea.hidden = true;
    document.getElementById('success-name').textContent = name ? ', ' + name.split(' ')[0] : '';
    successPanel.hidden = false;
    successPanel.focus();
    successPanel.scrollIntoView({ block: 'center' });
  }

  /* ---------- 3. One form ----------
     Both forms work the same way, so this part is written once and used twice
     (see the two "setUpForm" lines at the bottom).
       idStart      what the ids of this form's boxes start with in contact.html
       hasCompany   true for the business form, which has a "Company" box
       formLabel    the first line of the message you receive
       emptyMessage what to say if the big message box is left empty */
  function setUpForm(form, options) {
    var statusBox = document.getElementById(options.statusId);
    var submitButton = document.getElementById(options.submitId);
    var triedToSubmit = false;
    var sending = false;

    function readValues() {
      return {
        name: form.elements.name.value.trim(),
        company: options.hasCompany ? form.elements.company.value.trim() : '',
        email: form.elements.email.value.trim(),
        message: form.elements.message.value.trim()
      };
    }

    // Returns a list of problems: [ { name, message, focus } ]
    function findProblems(values) {
      var problems = [
        {
          name: options.idStart + 'name',
          message: values.name ? '' : 'Enter your name.',
          focus: form.elements.name
        }
      ];
      if (options.hasCompany) {
        problems.push({
          name: options.idStart + 'company',
          message: values.company ? '' : 'Enter your company’s name.',
          focus: form.elements.company
        });
      }
      problems.push({
        name: options.idStart + 'email',
        message: !values.email ? 'Enter your email address.' :
          !FS.isValidEmail(values.email) ? 'Enter a valid email address, for example name@example.com.' : '',
        focus: form.elements.email
      });
      problems.push({
        name: options.idStart + 'message',
        message: !values.message ? options.emptyMessage :
          values.message.length < 10 ? 'Your message is very short. Please add a little more detail.' : '',
        focus: form.elements.message
      });
      return problems;
    }

    function showProblems(problems) {
      var remaining = [];
      problems.forEach(function (problem) {
        FS.setFieldError(form, problem.name, problem.message);
        if (problem.message) { remaining.push(problem); }
      });
      return remaining;
    }

    // After the first attempt, re-check while the visitor fixes things
    form.addEventListener('input', function () {
      if (!triedToSubmit || sending) { return; }
      if (!showProblems(findProblems(readValues())).length) {
        FS.setStatus(statusBox, null);
      }
    });

    function setSending(isSending) {
      sending = isSending;
      submitButton.disabled = isSending;
      submitButton.setAttribute('aria-busy', isSending ? 'true' : 'false');
      submitButton.innerHTML = isSending
        ? '<span class="spinner" aria-hidden="true"></span>Sending…'
        : 'Send message';
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (sending) { return; }

      triedToSubmit = true;
      var values = readValues();
      var problems = showProblems(findProblems(values));

      if (problems.length) {
        FS.setStatus(statusBox, 'error', problems.length === 1
          ? 'Please fix the field marked in red above, then send again.'
          : 'Please fix the ' + problems.length + ' fields marked in red above, then send again.');
        problems[0].focus.focus();
        return;
      }

      // Spam trap filled in = a robot. Pretend everything worked and send nothing.
      if (form.elements.favorite_color.value) {
        showSuccess(values.name);
        return;
      }

      if (!FS.isFormConnected()) {
        FS.setStatus(statusBox, 'error', FS.messages.notConnected);
        return;
      }

      // The first lines of the message say which form it came from
      var firstLines = 'Form: ' + options.formLabel + '\n' +
        (options.hasCompany ? 'Company: ' + values.company + '\n' : '');

      setSending(true);
      FS.setStatus(statusBox, 'info', 'Sending your message…');

      FS.sendForm({
        formType: 'contact',
        name: values.name,
        email: values.email,
        message: firstLines + '\n' + values.message,
        favorite_color: form.elements.favorite_color.value,   // spam trap — real people leave it empty
        elapsedMs: FS.timeOnPage()                            // spam check — time spent on the page
      }).then(function (answer) {
        setSending(false);
        if (answer && answer.ok) {
          showSuccess(values.name);
        } else {
          FS.setStatus(statusBox, 'error', (answer && answer.error) || FS.messages.sendFailed());
        }
      }).catch(function () {
        setSending(false);
        FS.setStatus(statusBox, 'error', FS.messages.sendFailed());
      });
    });
  }

  // Form 1: for businesses
  setUpForm(businessForm, {
    idStart: '',
    hasCompany: true,
    formLabel: 'For businesses',
    emptyMessage: 'Tell us what you’d like to hand over.',
    statusId: 'contact-status',
    submitId: 'contact-submit'
  });

  // Form 2: for job seekers
  setUpForm(careersForm, {
    idStart: 'careers-',
    hasCompany: false,
    formLabel: 'For job seekers',
    emptyMessage: 'Write your question.',
    statusId: 'careers-contact-status',
    submitId: 'careers-contact-submit'
  });

})();
