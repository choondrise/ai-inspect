import { ArrowUpRight, CircleHelp } from 'lucide-react';

import type { Screen } from '../workflows/model';
import { questions, rules, screens } from './content';

export function BusinessRules({ onPreview }: { onPreview: (screen: Screen) => void }) {
  return (
    <div className="reference">
      <header className="reference-heading">
        <h1>Business rules</h1>
        <p>Agreed behavior for the desktop pilot, with links to the corresponding screens.</p>
      </header>
      <section className="reference-card">
        <h2>Workflow and onboarding rules</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Rule</th>
                <th scope="col">Agreed behavior</th>
                <th scope="col">Design</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <th scope="row">
                    <small>{rule.id}</small>
                    {rule.title}
                  </th>
                  <td>{rule.rule}</td>
                  <td>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => onPreview(rule.screen)}
                    >
                      {screens[rule.screen].title} <ArrowUpRight size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="reference-card">
        <h2>Who can do what</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Capability</th>
                <th scope="col">Client operator</th>
                <th scope="col">Service owner</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Run an available workflow</th>
                <td>Yes</td>
                <td>Yes</td>
              </tr>
              <tr>
                <th scope="row">Save files for external review</th>
                <td>Yes</td>
                <td>When running a workflow</td>
              </tr>
              <tr>
                <th scope="row">Author and publish a workflow</th>
                <td>Can approve and publish their own workflow</td>
                <td>Can provide and publish workflows to the client’s server</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="reference-card">
        <h2>States and history</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">States</th>
                <th scope="col">What you can do next</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">First visit</th>
                <td>Welcome → Connected → Tour completed or skipped</td>
                <td>Start work or replay the walkthrough from Settings.</td>
              </tr>
              <tr>
                <th scope="row">Report run</th>
                <td>Confirm inputs → Processing → Ready, failed, or cancelled</td>
                <td>
                  Save a ready result and review it in your document tools. Correct inputs and start
                  a new attempt after a failure or cancellation.
                </td>
              </tr>
              <tr>
                <th scope="row">Chat turn</th>
                <td>Drafting workflow → Reply received or stopped</td>
                <td>Continue the thread or set up a trial when the draft is ready.</td>
              </tr>
              <tr>
                <th scope="row">Workflow version</th>
                <td>
                  Preparing checks → Trial setup → Generating outputs → Checking references → Review
                  → Published
                </td>
                <td>
                  Return to trial setup to change the inputs or references. Refine critical
                  mismatches in chat or explicitly override them to publish.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="reference-card">
        <h2>Future setup with a short code</h2>
        <p>
          Once AI Inspect is available in the Microsoft Store, the operator will install the app and
          enter a short invitation code. The service owner will generate that code on the client’s
          server. The app will use it to find the server and connect the device. Each code will work
          once and expire one week after issue. This preview simulates the connection.
        </p>
      </section>
    </div>
  );
}

export function Questions() {
  return (
    <div className="reference">
      <header className="reference-heading">
        <h1>Questions</h1>
        <p>Open decisions that affect how the operator uses the app.</p>
      </header>
      <section className="reference-card">
        <h2>
          <CircleHelp size={20} /> Open for review
        </h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Priority</th>
                <th scope="col">Question</th>
                <th scope="col">Who answers</th>
                <th scope="col">Why it matters</th>
                <th scope="col">Proposed default</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="tag">{item.priority}</span>
                  </td>
                  <th scope="row">
                    <small>{item.id}</small>
                    {item.question}
                  </th>
                  <td>{item.owner}</td>
                  <td>{item.impact}</td>
                  <td>{item.default}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
