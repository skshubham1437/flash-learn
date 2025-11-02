export class ContentProcessingError extends Error {
  constructor(
    message: string,
    public readonly input: string,
  ) {
    super(message);
    this.name = 'ContentProcessingError';
  }
}

export class NotionIntegrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotionIntegrationError';
  }
}

export class PaywallError extends ContentProcessingError {
  constructor(input: string) {
    super('Content is behind a paywall or requires authentication', input);
    this.name = 'PaywallError';
  }
}

export class UnsupportedContentError extends ContentProcessingError {
  constructor(input: string) {
    super('Content type is not supported', input);
    this.name = 'UnsupportedContentError';
  }
}

export class NetworkError extends ContentProcessingError {
  constructor(input: string, message: string = 'Network request failed') {
    super(message, input);
    this.name = 'NetworkError';
  }
}
