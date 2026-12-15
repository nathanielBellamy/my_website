import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';
import { ScrollFadeInDirective } from '../../directives/scroll-fade-in.directive';

@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  imports: [CommonModule, ScrollFadeInDirective, WatercolorTextComponent],
  templateUrl: './privacy-policy.component.html',
})
export class PrivacyPolicyComponent {}
