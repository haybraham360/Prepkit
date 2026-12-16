export const FRONTEND_NOTES = `# React Fundamentals

React is a JavaScript library for building user interfaces out of reusable components. A component is a JavaScript function that returns markup describing what should appear on screen. React keeps the UI in sync with application state: when state changes, React re-renders the affected components and updates the DOM efficiently.

JSX is a syntax extension that lets you write HTML-like markup inside JavaScript. JSX is compiled to plain function calls, so you can embed any JavaScript expression inside curly braces. Component names must start with a capital letter, otherwise React treats them as built-in HTML tags.

Props are the inputs a parent passes to a child component. Props are read-only: a component must never modify its own props. For example, a Button component might receive a label prop and an onClick prop.

\`\`\`jsx
function Greeting({ name }) {
  return <h1>Hello, {name}!</h1>;
}
\`\`\`
This component receives a name prop and renders a personalised heading.

# State and Hooks

State is data that a component remembers between renders and that changes over time. Hooks are special functions that let components use React features such as state and side effects. Hooks always start with the word "use".

**useState** — Declares a state variable and returns the current value plus a setter function that schedules a re-render.

**useEffect** — Runs side effects after render, such as fetching data, subscribing to events or updating the document title.

**useMemo** — Caches the result of an expensive calculation between renders until its dependencies change.

**useCallback** — Caches a function definition between renders so that child components receiving it as a prop do not re-render unnecessarily.

**useRef** — Holds a mutable value that persists across renders without causing a re-render when it changes; it is often used to reference DOM nodes.

**useContext** — Reads a value from a React context without passing props through every level of the tree.

The Rules of Hooks say you must only call Hooks at the top level of a component or custom Hook. Never call Hooks inside loops, conditions or nested functions, because React relies on the call order to match state to the right Hook.

\`\`\`jsx
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>;
}
\`\`\`
This component stores a counter in state and increments it each time the button is clicked.

A common mistake is mutating state directly, for example pushing into an array held in state. Instead, create a new array or object so React can detect the change. Another common error is forgetting that state updates are asynchronous: the new value is only visible on the next render.

# Effects and Data Fetching

The dependency array tells useEffect when to re-run the effect. An empty dependency array means the effect runs once after the first render. If you omit the array, the effect runs after every render, which can cause infinite loops when the effect also updates state.

A cleanup function is the function returned from an effect; React calls it before the effect re-runs and when the component unmounts. Cleanup is used to cancel subscriptions, timers and in-flight requests.

\`\`\`jsx
useEffect(() => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}, []);
\`\`\`
This effect starts a timer once and clears it when the component unmounts.

A race condition happens when an older request finishes after a newer one and overwrites fresh data. Avoid it by ignoring stale responses in the cleanup function or by using a data-fetching library such as React Query.

# Rendering and Performance

The virtual DOM is a lightweight in-memory representation of the UI that React compares between renders. Reconciliation is the process React uses to diff the previous and next virtual DOM trees and apply the minimum set of changes to the real DOM.

Keys are stable identifiers that help React match list items between renders. Never use the array index as a key when items can be reordered, inserted or deleted, because React may reuse the wrong component state.

React.memo is a higher-order component that skips re-rendering a component when its props have not changed. Memoization only helps when the work avoided is more expensive than the comparison itself, so measure before optimising.

Code splitting is the technique of loading parts of the bundle only when they are needed, for example with React.lazy and Suspense. Lazy loading reduces the size of the initial JavaScript download and improves time to interactive.

# State Management

Lifting state up means moving shared state to the closest common parent of the components that need it. Prop drilling is passing props through many intermediate components that do not use them. Context solves prop drilling for values that many components need, such as the current theme or the signed-in user.

A controlled component is a form input whose value is driven by React state. An uncontrolled component keeps its own value in the DOM and is read with a ref. Controlled inputs make validation and conditional logic easier.

Redux is a predictable state container that stores global state in a single store and updates it with pure reducer functions. A reducer is a pure function that takes the current state and an action and returns the next state. For many apps, useReducer and context are enough before reaching for an external library.

# JavaScript Essentials

A closure is a function that remembers the variables from the scope where it was created, even after that scope has finished executing. Closures power callbacks, event handlers and Hooks. A stale closure is a bug where a callback keeps reading an old value of state because it captured it in an earlier render.

The event loop is the mechanism that lets JavaScript run asynchronous code on a single thread by processing the call stack, then microtasks such as resolved promises, then macrotasks such as timers. A Promise represents a value that will be available in the future, and async/await is syntax for writing promise-based code that reads like synchronous code.

Hoisting is JavaScript's behaviour of moving declarations to the top of their scope before execution; let and const are hoisted but stay in the temporal dead zone until their declaration runs. The difference between == and === is that === compares without type coercion, so it is the safer default.

# Web Fundamentals and Accessibility

The critical rendering path is the sequence of steps the browser takes to turn HTML, CSS and JavaScript into pixels on screen. Core Web Vitals are Google's user-experience metrics: Largest Contentful Paint measures loading, Interaction to Next Paint measures responsiveness, and Cumulative Layout Shift measures visual stability.

Semantic HTML is using elements that describe their meaning, such as nav, main, button and article, instead of generic divs. Semantic HTML improves accessibility, SEO and keyboard navigation for free. ARIA attributes add accessibility information when native semantics are not enough, but the first rule of ARIA is to prefer a native element when one exists.

Server-side rendering is generating the HTML for a page on the server for each request, which improves first paint and SEO. Hydration is the process where React attaches event handlers to server-rendered HTML so it becomes interactive. A hydration mismatch occurs when the server and client render different markup, for example when rendering the current time.
`;
