import { Component, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  /** A new value, such as another route, leaves the recovery view. */
  readonly resetKey?: string;
  readonly onStart: () => void;
  readonly children: ReactNode;
}

interface State {
  readonly broken: boolean;
  readonly resetKey: string | undefined;
}

/** A render that throws shows a way on. The error text is never shown. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { broken: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { broken: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): State | null {
    return props.resetKey === state.resetKey ? null : { broken: false, resetKey: props.resetKey };
  }

  private readonly again = (): void => {
    this.setState({ broken: false });
  };

  override render(): ReactNode {
    if (!this.state.broken) {
      return this.props.children;
    }
    return <Recovery onAgain={this.again} onStart={() => { this.props.onStart(); this.again(); }} />;
  }
}

function Recovery({ onAgain, onStart }: { readonly onAgain: () => void; readonly onStart: () => void }) {
  const { t } = useTranslation();
  return (
    <section data-testid="crash">
      <p role="alert">{t("crash.title")}</p>
      <button data-testid="crash-again" type="button" onClick={onAgain}>{t("crash.again")}</button>
      <button data-testid="crash-start" type="button" onClick={onStart}>{t("crash.start")}</button>
    </section>
  );
}
