import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';

const tutorialSteps = [
  {
    title: '01. Create a workspace project',
    section: 'Organize',
    description: 'Projects isolate forms, API keys, and webhooks for separate products, environments, or clients. Open Projects in the sidebar to create one.',
    tip: 'Switch active projects anytime from the workspace selector at the top of the sidebar.',
  },
  {
    title: '02. Build and publish a form',
    section: 'Create',
    description: 'Select New form to define short answers, emails, long answers, dropdown selects, or checkboxes, then publish to receive a hosted /s/:slug URL and a JSON /f/:slug endpoint.',
    tip: 'You can add, reorder, or delete fields anytime inside the form details panel.',
  },
  {
    title: '03. Collect and export responses',
    section: 'Responses',
    description: 'Incoming submissions appear immediately in Responses. Filter by date range, inspect full JSON payloads, restore soft-deleted items, and export clean CSV files.',
    tip: 'Use the built-in _gotcha honeypot field in custom HTML forms to silently drop automated bot spam.',
  },
  {
    title: '04. Connect signed HTTPS webhooks',
    section: 'Automate',
    description: 'Configure project webhooks to receive submission.created events verified with X-Webhook-Signature, and run instant test deliveries from the Webhooks panel.',
    tip: 'Save webhook signing secrets and rotated form API keys immediately when displayed.',
  },
];

export function TutorialGuide({ onDismiss }) {
  const [stepIndex, setStepIndex] = useState(0);
  const step = tutorialSteps[stepIndex];

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onDismiss();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  return (
    <div
      className="tutorial-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <section
        className="tutorial-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        aria-describedby="tutorial-description"
      >
        <div className="tutorial-topline">
          <span><BookOpen size={15} /> FormSlug Quick Guide</span>
          <button type="button" className="tutorial-close" onClick={onDismiss} aria-label="Close tutorial">×</button>
        </div>
        <div className="tutorial-progress" aria-label={`Step ${stepIndex + 1} of ${tutorialSteps.length}`}>
          {tutorialSteps.map((tutorialStep, index) => (
            <span key={tutorialStep.title} className={index <= stepIndex ? 'complete' : ''} />
          ))}
        </div>
        <div className="tutorial-step-label">{step.section}</div>
        <h2 id="tutorial-title">{step.title}</h2>
        <p id="tutorial-description">{step.description}</p>
        <div className="tutorial-tip">
          <span>{step.tip}</span>
        </div>
        <div className="tutorial-footer">
          <button className="tutorial-skip" type="button" onClick={onDismiss}>Skip guide</button>
          <div className="tutorial-controls">
            {stepIndex > 0 && (
              <button className="tutorial-previous" type="button" onClick={() => setStepIndex((current) => current - 1)}>
                <ArrowLeft size={15} /> Back
              </button>
            )}
            <button
              className="tutorial-next"
              type="button"
              onClick={() => {
                if (stepIndex === tutorialSteps.length - 1) {
                  onDismiss();
                } else {
                  setStepIndex((current) => current + 1);
                }
              }}
            >
              {stepIndex === tutorialSteps.length - 1 ? 'Finish guide' : 'Next'} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
