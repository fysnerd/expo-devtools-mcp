/**
 * Element registry for interactive elements
 *
 * Tracks registered UI elements for tap/fill commands.
 */

import { MutableRefObject } from 'react';

export interface RegisteredElement {
  uid: string;
  ref: MutableRefObject<any>;
  type: string;
  accessibilityLabel?: string;
  testID?: string;
  onPress?: () => void;
  onChangeText?: (text: string) => void;
}

class ElementRegistry {
  private elements = new Map<string, RegisteredElement>();
  private counter = 0;

  register(element: Omit<RegisteredElement, 'uid'>): string {
    const uid = `elem_${++this.counter}`;
    this.elements.set(uid, { ...element, uid });
    return uid;
  }

  unregister(uid: string): void {
    this.elements.delete(uid);
  }

  get(uid: string): RegisteredElement | undefined {
    return this.elements.get(uid);
  }

  getAll(): RegisteredElement[] {
    return Array.from(this.elements.values());
  }

  clear(): void {
    this.elements.clear();
    this.counter = 0;
  }
}

export const elementRegistry = new ElementRegistry();
